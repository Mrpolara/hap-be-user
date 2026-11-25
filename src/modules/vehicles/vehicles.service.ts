import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Pool } from 'pg';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { PG_POOL } from '@/database/database.constants';
import { INVENTORY_HOLDING_STATUS_SQL } from '@/database/inventory-hold';
import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';
import { DiscoveryQueryDto } from './dto/discovery-query.dto';
import {
    toPublicVehicleView,
    type DiscoveryVehicleRow,
} from './public-vehicle.mapper';

type DiscoverySort =
    'distance_asc' | 'price_asc' | 'price_desc' | 'newest' | 'rating_desc';
type Cursor = { v: 1; sort: DiscoverySort; key: string | number; id: string };
type VehicleRow = DiscoveryVehicleRow;
type NormalizedQuery = {
    limit: number;
    sort: DiscoverySort;
    lat?: number;
    lng?: number;
    radiusKm?: number;
    cityId?: string;
    startAt?: Date;
    endAt?: Date;
    q?: string;
    vehicleType?: string[];
    fuelType?: string[];
    transmission?: string[];
    minPrice?: number;
    maxPrice?: number;
    cursor?: Cursor;
    vehicleId?: string;
};

/*
 * Public discovery.
 * The pool query below is the documented raw-SQL exception: earthdistance
 * filters and signed cursors are not expressed in Drizzle. Distance uses
 * the stored point. The mapper publishes the coarse grid and, only for an
 * authenticated viewer, isFavorite.
 */
@Injectable()
export class VehiclesService {
    constructor(
        @Inject(PG_POOL) private readonly pool: Pool,
        private readonly config: ConfigService,
        private readonly storage: FirebaseStorageService,
    ) {}

    /*
     * Active vehicles for the public list.
     * viewerUserId does not change which rows match. It only adds isFavorite.
     */
    async list(query: DiscoveryQueryDto, viewerUserId?: string) {
        const normalized = this.validateQuery(query);
        const rows = await this.query(normalized, viewerUserId);
        const hasMore = rows.length > normalized.limit;
        const page = rows.slice(0, normalized.limit);
        const vehicles = await Promise.all(
            page.map((row) => this.toResponse(row, viewerUserId)),
        );
        const last = page.at(-1);
        return {
            vehicles,
            nextCursor:
                hasMore && last
                    ? this.encodeCursor(
                          normalized.sort,
                          this.cursorKey(last, normalized.sort),
                          last.id,
                      )
                    : null,
        };
    }

    /*
     * One active vehicle. Draft, inactive, rejected, and vehicles whose
     * owner is not active are not found. Favorite rules match list.
     */
    async findOne(id: string, viewerUserId?: string) {
        const rows = await this.query(
            {
                limit: 1,
                sort: 'newest',
                vehicleId: id,
            },
            viewerUserId,
        );
        const row = rows[0];
        if (!row) throw new NotFoundError('Vehicle not found');
        return this.toResponse(row, viewerUserId);
    }

    private validateQuery(query: DiscoveryQueryDto): NormalizedQuery {
        const hasCoordinates =
            query.lat !== undefined || query.lng !== undefined;
        if (
            hasCoordinates &&
            (query.lat === undefined || query.lng === undefined)
        ) {
            throw new ValidationError('lat and lng must be provided together');
        }
        if (query.radiusKm !== undefined && !hasCoordinates) {
            throw new ValidationError('radiusKm requires lat and lng');
        }
        const defaultRadius = this.config.getOrThrow<number>(
            'DISCOVERY_DEFAULT_RADIUS_KM',
        );
        const maxRadius = this.config.getOrThrow<number>(
            'DISCOVERY_MAX_RADIUS_KM',
        );
        const radiusKm = hasCoordinates
            ? (query.radiusKm ?? defaultRadius)
            : undefined;
        if (radiusKm !== undefined && radiusKm > maxRadius) {
            throw new ValidationError(`radiusKm must not exceed ${maxRadius}`);
        }
        const hasAvailability =
            query.startAt !== undefined || query.endAt !== undefined;
        let startAt: Date | undefined;
        let endAt: Date | undefined;
        if (hasAvailability) {
            if (!query.startAt || !query.endAt)
                throw new ValidationError(
                    'startAt and endAt must be provided together',
                );
            startAt = new Date(query.startAt);
            endAt = new Date(query.endAt);
            if (startAt.getTime() < Date.now())
                throw new ValidationError('startAt must not be in the past');
            if (endAt <= startAt)
                throw new ValidationError('endAt must be after startAt');
            const maxDays = this.config.getOrThrow<number>(
                'DISCOVERY_MAX_AVAILABILITY_DAYS',
            );
            if (endAt.getTime() - startAt.getTime() > maxDays * 86_400_000) {
                throw new ValidationError(
                    `Availability range must not exceed ${maxDays} days`,
                );
            }
        }
        if (
            query.minPrice !== undefined &&
            query.maxPrice !== undefined &&
            query.minPrice > query.maxPrice
        ) {
            throw new ValidationError('minPrice must not exceed maxPrice');
        }
        const sort = (query.sort ??
            (hasCoordinates ? 'distance_asc' : 'newest')) as DiscoverySort;
        if (sort === 'distance_asc' && !hasCoordinates)
            throw new ValidationError('distance_asc requires lat and lng');
        return {
            ...query,
            limit: query.limit ?? 20,
            sort,
            radiusKm,
            startAt,
            endAt,
            cursor: query.cursor
                ? this.decodeCursor(query.cursor, sort)
                : undefined,
        };
    }

    /*
     * earthdistance uses the stored coordinates. The selected latitude and
     * longitude stay at full precision until the mapper coarsens them.
     * Overlap matches bookings_no_overlap and
     * vehicle_availability_blocks_no_overlap: half-open tstzrange, and every
     * pending_payment, pending_owner_approval, confirmed, or active booking.
     * payment_deadline_at does not free a row. hold_expires_at is unused.
     * The favorites left join runs only for an authenticated viewer.
     * Hidden reviews stay stored and are left out of the rating aggregate.
     * The cursor predicate is applied after the filter so the signature
     * covers the sort key the client already received.
     */
    private async query(
        input: NormalizedQuery,
        viewerUserId?: string,
    ): Promise<VehicleRow[]> {
        const values: unknown[] = [];
        const parameter = (value: unknown) => {
            values.push(value);
            return `$${values.length}`;
        };
        const where = [
            "v.status = 'active'",
            "u.status = 'active'",
            'u.deleted_at IS NULL',
            'c.is_active = true',
        ];
        let distance = 'NULL::double precision';
        if (input.lat !== undefined && input.lng !== undefined) {
            const lat = parameter(input.lat);
            const lng = parameter(input.lng);
            distance = `earth_distance(ll_to_earth(v.latitude::float8, v.longitude::float8), ll_to_earth(${lat}::float8, ${lng}::float8)) / 1000.0`;
            const radius = parameter(input.radiusKm);
            where.push(
                `earth_box(ll_to_earth(${lat}::float8, ${lng}::float8), ${radius}::float8 * 1000.0) @> ll_to_earth(v.latitude::float8, v.longitude::float8)`,
                `${distance} <= ${radius}::float8`,
            );
        }
        if (input.vehicleId)
            where.push(`v.id = ${parameter(input.vehicleId)}::uuid`);
        if (input.cityId)
            where.push(`v.city_id = ${parameter(input.cityId)}::uuid`);
        if (input.q)
            where.push(
                `concat_ws(' ', v.brand, v.model) ILIKE ${parameter(`%${input.q}%`)}`,
            );
        if (input.vehicleType?.length)
            where.push(
                `v.vehicle_type = ANY(${parameter(input.vehicleType)}::vehicle_type[])`,
            );
        if (input.fuelType?.length)
            where.push(
                `v.fuel_type = ANY(${parameter(input.fuelType)}::fuel_type[])`,
            );
        if (input.transmission?.length)
            where.push(
                `v.transmission = ANY(${parameter(input.transmission)}::transmission[])`,
            );
        if (input.minPrice !== undefined)
            where.push(`v.daily_rate >= ${parameter(input.minPrice)}`);
        if (input.maxPrice !== undefined)
            where.push(`v.daily_rate <= ${parameter(input.maxPrice)}`);
        if (input.startAt && input.endAt) {
            const startAt = parameter(input.startAt);
            const endAt = parameter(input.endAt);
            const window = `tstzrange(${startAt}::timestamptz, ${endAt}::timestamptz, '[)')`;
            where.push(
                `NOT EXISTS (SELECT 1 FROM bookings b WHERE b.vehicle_id = v.id AND b.status IN (${INVENTORY_HOLDING_STATUS_SQL}) AND tstzrange(b.start_time, b.end_time, '[)') && ${window})`,
                `NOT EXISTS (SELECT 1 FROM vehicle_availability_blocks ab WHERE ab.vehicle_id = v.id AND tstzrange(ab.starts_at, ab.ends_at, '[)') && ${window})`,
            );
        }
        const order = this.orderBy(input.sort);
        const cursorWhere = input.cursor
            ? this.cursorWhere(input.cursor, input.sort, parameter)
            : '';
        const favoriteSelect = viewerUserId
            ? '(fav.user_id IS NOT NULL) AS is_favorite'
            : 'NULL::boolean AS is_favorite';
        const favoriteJoin = viewerUserId
            ? `LEFT JOIN favorites fav ON fav.vehicle_id = v.id AND fav.user_id = ${parameter(viewerUserId)}::uuid`
            : '';
        const query = `WITH filtered AS (
            SELECT v.id, v.owner_id, v.brand, v.model, v.manufacturing_year, v.seating_capacity, v.color,
                v.daily_rate, v.security_deposit, v.vehicle_type, v.transmission, v.fuel_type,
                v.area, v.city_id, c.name AS city_name, c.state AS city_state, v.created_at,
                v.latitude::text AS latitude, v.longitude::text AS longitude,
                primary_image.storage_key, ${distance} AS distance_km,
                COALESCE(ratings.rating, 0)::text AS rating,
                COALESCE(ratings.rating_count, 0)::text AS rating_count,
                ${favoriteSelect}
            FROM vehicles v JOIN users u ON u.id = v.owner_id JOIN cities c ON c.id = v.city_id
            LEFT JOIN (
                SELECT DISTINCT ON (vehicle_id) vehicle_id, storage_key
                FROM vehicle_images WHERE is_primary = true
                ORDER BY vehicle_id, created_at ASC
            ) primary_image ON primary_image.vehicle_id = v.id
            LEFT JOIN (
                SELECT r.vehicle_id, round(avg(r.rating)::numeric, 2) AS rating, count(*) AS rating_count
                FROM vehicle_reviews r JOIN bookings rb ON rb.id = r.booking_id
                WHERE rb.status = 'completed' AND rb.vehicle_id = r.vehicle_id AND rb.customer_id = r.customer_id AND r.hidden_at IS NULL
                GROUP BY r.vehicle_id
            ) ratings ON ratings.vehicle_id = v.id
            ${favoriteJoin}
            WHERE ${where.join(' AND ')}
        ) SELECT * FROM filtered${cursorWhere ? ` WHERE ${cursorWhere}` : ''} ORDER BY ${order} LIMIT ${parameter(input.limit + 1)}`;
        return (await this.pool.query<VehicleRow>(query, values)).rows;
    }

    private orderBy(sort: DiscoverySort): string {
        switch (sort) {
            case 'distance_asc':
                return 'distance_km ASC, id ASC';
            case 'price_asc':
                return 'daily_rate ASC, id ASC';
            case 'price_desc':
                return 'daily_rate DESC, id DESC';
            case 'rating_desc':
                return 'rating::numeric DESC, id DESC';
            case 'newest':
                return 'created_at DESC, id DESC';
        }
    }

    private cursorWhere(
        cursor: Cursor,
        sort: DiscoverySort,
        parameter: (value: unknown) => string,
    ): string {
        const key = parameter(cursor.key);
        const id = parameter(cursor.id);
        switch (sort) {
            case 'distance_asc':
                return `(distance_km, id) > (${key}::float8, ${id}::uuid)`;
            case 'price_asc':
                return `(daily_rate, id) > (${key}::numeric, ${id}::uuid)`;
            case 'price_desc':
                return `(daily_rate, id) < (${key}::numeric, ${id}::uuid)`;
            case 'rating_desc':
                return `(rating::numeric, id) < (${key}::numeric, ${id}::uuid)`;
            case 'newest':
                return `(created_at, id) < (${key}::timestamptz, ${id}::uuid)`;
        }
    }

    /*
     * The signed URL addresses owners/{ownerId}/vehicles/{vehicleId}/images/.
     * That object key contains the owner id, and a GCS v4 URL includes the
     * key. The JSON body does not return ownerId. Changing the prefix would
     * break owner upload checks, so the path stays until a storage migration.
     */
    private async toResponse(row: VehicleRow, viewerUserId?: string) {
        const imageUrl = row.storage_key
            ? await this.storage.signedVehicleRead(
                  row.owner_id,
                  row.id,
                  row.storage_key,
              )
            : null;
        return toPublicVehicleView(row, {
            imageUrl,
            includeFavorite: viewerUserId !== undefined,
        });
    }

    private cursorKey(row: VehicleRow, sort: DiscoverySort): string | number {
        switch (sort) {
            case 'distance_asc':
                return row.distance_km ?? 0;
            case 'price_asc':
            case 'price_desc':
                return row.daily_rate;
            case 'rating_desc':
                return row.rating;
            case 'newest':
                return row.created_at.toISOString();
        }
    }

    private encodeCursor(
        sort: DiscoverySort,
        key: string | number,
        id: string,
    ): string {
        const payload = Buffer.from(
            JSON.stringify({ v: 1, sort, key, id }),
        ).toString('base64url');
        return `${payload}.${this.sign(payload)}`;
    }

    private decodeCursor(cursor: string, sort: DiscoverySort): Cursor {
        const [payload, signature, extra] = cursor.split('.');
        if (
            !payload ||
            !signature ||
            extra ||
            !this.signaturesMatch(payload, signature)
        )
            throw new ValidationError('Cursor is invalid');
        try {
            const parsed = JSON.parse(
                Buffer.from(payload, 'base64url').toString('utf8'),
            ) as Cursor;
            if (
                parsed.v !== 1 ||
                parsed.sort !== sort ||
                typeof parsed.id !== 'string' ||
                !this.isCursorKey(parsed.key)
            )
                throw new ValidationError('Cursor is invalid');
            return parsed;
        } catch (error) {
            if (error instanceof ValidationError) throw error;
            throw new ValidationError('Cursor is invalid');
        }
    }

    private sign(payload: string): string {
        return createHmac(
            'sha256',
            this.config.getOrThrow<string>('AUTH_RATE_LIMIT_SECRET'),
        )
            .update(payload)
            .digest('base64url');
    }

    private signaturesMatch(payload: string, signature: string): boolean {
        const expected = Buffer.from(this.sign(payload));
        const actual = Buffer.from(signature);
        return (
            expected.length === actual.length &&
            timingSafeEqual(expected, actual)
        );
    }

    private isCursorKey(value: unknown): value is string | number {
        return (
            (typeof value === 'string' && value.length > 0) ||
            (typeof value === 'number' && Number.isFinite(value))
        );
    }
}
