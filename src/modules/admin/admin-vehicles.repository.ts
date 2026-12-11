import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    ilike,
    inArray,
    or,
    type SQL,
} from 'drizzle-orm';

import type { AdminSortOrder } from '@/common/http/admin-list-query.dto';
import { escapeIlike, isUuid } from '@/common/http/admin-list-search';
import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import {
    auditLogs,
    vehicleDocuments,
    vehicleExtrasFeatures,
    vehicleImages,
    vehicles,
} from '@/database/schema';
import type {
    Vehicle,
    VehicleStatus,
    VehicleType,
} from '@/database/types';
import type { VehicleArtifacts } from '@/modules/owners/owners-vehicles.repository';
import {
    loadRequiredVehicleDocumentTypes,
    type RequiredVehicleDocumentConfig,
} from '@/modules/owners/required-vehicle-documents';

import type { AdminVehicleSortBy } from './dto/list-admin-vehicles.query.dto';

export type AdminVehicleListFilter = {
    statuses: VehicleStatus[];
    vehicleType?: VehicleType;
    ownerId?: string;
    cityId?: string;
    q?: string;
    sortBy: AdminVehicleSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

/*
 * Persistence for admin vehicle review.
 * The service opens the transaction and passes it to review().
 */
@Injectable()
export class AdminVehiclesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Legal lists used to decide whether a pending vehicle may become active.
     */
    requiredDocumentTypes(
        db: DrizzleDbOrTx = this.db,
    ): Promise<RequiredVehicleDocumentConfig> {
        return loadRequiredVehicleDocumentTypes(db);
    }

    /*
     * Admin vehicle queue with search, whitelist sort, filters, and totals.
     */
    async list(
        filter: AdminVehicleListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: Vehicle[]; total: number }> {
        const where = this.listWhere(filter);
        const order = this.orderBy(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count() })
            .from(vehicles)
            .where(where);
        const rows = await db
            .select()
            .from(vehicles)
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows,
            total: Number(totalRow?.total ?? 0),
        };
    }

    /*
     * Locks one vehicle for the approve check and the status write.
     * The service rejects the approval when the legal packet is incomplete.
     */
    async lockById(vehicleId: string, tx: DrizzleDbOrTx) {
        const [vehicle] = await tx
            .select()
            .from(vehicles)
            .where(eq(vehicles.id, vehicleId))
            .for('update');
        return vehicle;
    }

    /*
     * Images, documents, and features for the review read model.
     * An empty id list does not issue an IN () query.
     */
    async artifactsFor(
        vehicleIds: string[],
        db: DrizzleDbOrTx = this.db,
    ): Promise<VehicleArtifacts> {
        if (!vehicleIds.length) {
            return { images: [], documents: [], features: [] };
        }
        /*
         * Sequential reads. A transaction client cannot run these in parallel.
         */
        const images = await db
            .select()
            .from(vehicleImages)
            .where(inArray(vehicleImages.vehicleId, vehicleIds))
            .orderBy(
                asc(vehicleImages.sortOrder),
                asc(vehicleImages.createdAt),
            );
        const documents = await db
            .select()
            .from(vehicleDocuments)
            .where(inArray(vehicleDocuments.vehicleId, vehicleIds))
            .orderBy(desc(vehicleDocuments.createdAt));
        const features = await db
            .select()
            .from(vehicleExtrasFeatures)
            .where(inArray(vehicleExtrasFeatures.vehicleId, vehicleIds))
            .orderBy(asc(vehicleExtrasFeatures.createdAt));
        return { images, documents, features };
    }

    /*
     * Updates one pending vehicle and writes the matching audit row.
     * The caller must pass the service transaction. A vehicle that is no longer
     * pending matches zero rows; the service turns that into NotFoundError.
     */
    async review(
        actorId: string,
        vehicleId: string,
        status: 'active' | 'rejected',
        reason: string | null,
        tx: DrizzleDbOrTx,
    ) {
        const [vehicle] = await tx
            .update(vehicles)
            .set({
                status,
                reviewedAt: new Date(),
                reviewedBy: actorId,
                rejectionReason: reason,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(vehicles.id, vehicleId),
                    eq(vehicles.status, 'pending_verification'),
                ),
            )
            .returning();
        if (!vehicle) return undefined;
        await tx.insert(auditLogs).values({
            actorId,
            action:
                status === 'active' ? 'vehicle.approved' : 'vehicle.rejected',
            entityType: 'vehicle',
            entityId: vehicleId,
            metadata: reason ? { reason } : null,
        });
        return vehicle;
    }

    private listWhere(filter: AdminVehicleListFilter): SQL | undefined {
        const parts: SQL[] = [inArray(vehicles.status, filter.statuses)];
        if (filter.vehicleType) {
            parts.push(eq(vehicles.vehicleType, filter.vehicleType));
        }
        if (filter.ownerId) {
            parts.push(eq(vehicles.ownerId, filter.ownerId));
        }
        if (filter.cityId) {
            parts.push(eq(vehicles.cityId, filter.cityId));
        }
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const normalized = filter.q
                .toUpperCase()
                .replace(/\s+/g, '');
            const searchParts: SQL[] = [
                ilike(vehicles.brand, pattern),
                ilike(vehicles.model, pattern),
                ilike(vehicles.registrationNumberNormalized, `%${escapeIlike(normalized)}%`),
            ];
            if (isUuid(filter.q)) {
                searchParts.unshift(eq(vehicles.id, filter.q));
            }
            parts.push(or(...searchParts)!);
        }
        return and(...parts);
    }

    private orderBy(sortBy: AdminVehicleSortBy, sortOrder: AdminSortOrder) {
        const column = {
            submittedAt: vehicles.submittedAt,
            createdAt: vehicles.createdAt,
            updatedAt: vehicles.updatedAt,
            reviewedAt: vehicles.reviewedAt,
            status: vehicles.status,
            dailyRate: vehicles.dailyRate,
            brand: vehicles.brand,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(vehicles.id)] as const;
    }
}
