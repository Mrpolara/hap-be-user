import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Pool } from 'pg';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { PG_POOL } from '@/database/database.constants';
import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';
import { DiscoveryQueryDto } from './dto/discovery-query.dto';

type DiscoverySort =
    'distance_asc' | 'price_asc' | 'price_desc' | 'newest' | 'rating_desc';
type Cursor = { v: 1; sort: DiscoverySort; key: string | number; id: string };
type VehicleRow = {
    id: string;
    owner_id: string;
    brand: string;
    model: string;
    manufacturing_year: number;
    seating_capacity: number;
    color: string;
    daily_rate: string;
    security_deposit: string;
    vehicle_type: string;
    transmission: string;
    fuel_type: string;
    area: string;
    city_id: string;
    city_name: string;
    city_state: string;
    created_at: Date;
    storage_key: string | null;
    distance_km: number | null;
    rating: string;
    rating_count: string;
};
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

@Injectable()
export class VehiclesService {
    constructor(
        // Documented discovery SQL exception: earthdistance filters and signed
        // cursors are not expressed through the repository layer.
        @Inject(PG_POOL) private readonly pool: Pool,
        private readonly config: ConfigService,
        private readonly storage: FirebaseStorageService,
    ) {}

    async list(query: DiscoveryQueryDto) {
        const normalized = this.validateQuery(query);
        const rows = await this.query(normalized);
        const hasMore = rows.length > normalized.limit;
        const page = rows.slice(0, normalized.limit);
        const vehicles = await Promise.all(
            page.map((row) => this.toResponse(row)),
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

    async findOne(id: string) {
        const rows = await this.query({
            limit: 1,
            sort: 'newest',
            vehicleId: id,
        });
        const row = rows[0];
        if (!row) throw new NotFoundError('Vehicle not found');
        return this.toResponse(row);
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

    private async query(input: NormalizedQuery): Promise<VehicleRow[]> {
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
            where.push(
                `NOT EXISTS (SELECT 1 FROM bookings b WHERE b.vehicle_id = v.id AND b.start_time < ${endAt}::timestamptz AND b.end_time > ${startAt}::timestamptz AND (b.status IN ('pending_owner_approval', 'confirmed', 'active') OR (b.status = 'pending_payment' AND b.hold_expires_at > now())))`,
                `NOT EXISTS (SELECT 1 FROM vehicle_availability_blocks ab WHERE ab.vehicle_id = v.id AND ab.starts_at < ${endAt}::timestamptz AND ab.ends_at > ${startAt}::timestamptz)`,
            );
        }
        const order = this.orderBy(input.sort);
        const cursorWhere = input.cursor
            ? this.cursorWhere(input.cursor, input.sort, parameter)
            : '';
        const query = `WITH filtered AS (
            SELECT v.id, v.owner_id, v.brand, v.model, v.manufacturing_year, v.seating_capacity, v.color,
                v.daily_rate, v.security_deposit, v.vehicle_type, v.transmission, v.fuel_type,
                v.area, v.city_id, c.name AS city_name, c.state AS city_state, v.created_at,
                primary_image.storage_key, ${distance} AS distance_km,
                COALESCE(ratings.rating, 0)::text AS rating,
                COALESCE(ratings.rating_count, 0)::text AS rating_count
            FROM vehicles v JOIN users u ON u.id = v.owner_id JOIN cities c ON c.id = v.city_id
            LEFT JOIN (
                SELECT DISTINCT ON (vehicle_id) vehicle_id, storage_key
                FROM vehicle_images WHERE is_primary = true
                ORDER BY vehicle_id, created_at ASC
            ) primary_image ON primary_image.vehicle_id = v.id
            LEFT JOIN (
                SELECT r.vehicle_id, round(avg(r.rating)::numeric, 2) AS rating, count(*) AS rating_count
                FROM vehicle_reviews r JOIN bookings rb ON rb.id = r.booking_id
                WHERE rb.status = 'completed' AND rb.vehicle_id = r.vehicle_id AND rb.customer_id = r.customer_id
                GROUP BY r.vehicle_id
            ) ratings ON ratings.vehicle_id = v.id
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

    private async toResponse(row: VehicleRow) {
        const imageUrl = row.storage_key
            ? await this.storage.signedVehicleRead(
                  row.owner_id,
                  row.id,
                  row.storage_key,
              )
            : null;
        return {
            id: row.id,
            brand: row.brand,
            model: row.model,
            manufacturingYear: row.manufacturing_year,
            seatingCapacity: row.seating_capacity,
            color: row.color,
            vehicleType: row.vehicle_type,
            transmission: row.transmission,
            fuelType: row.fuel_type,
            dailyRate: row.daily_rate,
            securityDeposit: row.security_deposit,
            area: row.area,
            city: {
                id: row.city_id,
                name: row.city_name,
                state: row.city_state,
            },
            imageUrl,
            distanceKm: row.distance_km,
            rating: Number(row.rating),
            ratingCount: Number(row.rating_count),
            createdAt: row.created_at,
        };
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
