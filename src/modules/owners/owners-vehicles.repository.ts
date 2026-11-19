import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import {
    bookings,
    masterFeatures,
    vehicleAvailabilityBlocks,
    vehicleDocuments,
    vehicleExtrasFeatures,
    vehicleImages,
    vehicles,
} from '@/database/schema';
import type {
    NewVehicle,
    Vehicle,
    VehicleDocument,
    VehicleExtraFeature,
    VehicleImage,
} from '@/database/types';

import {
    loadRequiredVehicleDocumentTypes,
    type RequiredVehicleDocumentConfig,
} from './required-vehicle-documents';

export type InsertVehicleDocumentResult =
    { outcome: 'conflict' } | { outcome: 'created'; document: VehicleDocument };

export type VehicleArtifacts = {
    images: VehicleImage[];
    documents: VehicleDocument[];
    features: VehicleExtraFeature[];
};

/*
 * Persistence for one owner's fleet.
 * Multi-step writes receive the service transaction. This class does not open one.
 */
@Injectable()
export class OwnersVehiclesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Legal lists from platform_settings. The service decides which list applies.
     */
    requiredDocumentTypes(
        db: DrizzleDbOrTx = this.db,
    ): Promise<RequiredVehicleDocumentConfig> {
        return loadRequiredVehicleDocumentTypes(db);
    }

    /*
     * Fleet list for one owner. Other owners' rows are not selected.
     */
    listByOwner(ownerId: string, db: DrizzleDbOrTx = this.db) {
        return db
            .select()
            .from(vehicles)
            .where(eq(vehicles.ownerId, ownerId))
            .orderBy(desc(vehicles.createdAt), desc(vehicles.id));
    }

    /*
     * One vehicle for this owner. Another owner's id is not returned.
     */
    findOwned(id: string, ownerId: string, db: DrizzleDbOrTx = this.db) {
        return db.query.vehicles.findFirst({
            where: and(eq(vehicles.id, id), eq(vehicles.ownerId, ownerId)),
        });
    }

    /*
     * Locks the owner-scoped row for the rest of the service transaction.
     * A missing row means the vehicle is not theirs or does not exist.
     */
    async lockOwned(id: string, ownerId: string, tx: DrizzleDbOrTx) {
        const [vehicle] = await tx
            .select()
            .from(vehicles)
            .where(and(eq(vehicles.id, id), eq(vehicles.ownerId, ownerId)))
            .for('update');
        return vehicle;
    }

    async create(
        data: NewVehicle,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Vehicle> {
        const [vehicle] = await db.insert(vehicles).values(data).returning();
        return vehicle;
    }

    /*
     * Updates only the owner-scoped row. A missing row means the vehicle is
     * not theirs or does not exist.
     */
    async updateOwned(
        id: string,
        ownerId: string,
        data: Partial<NewVehicle>,
        db: DrizzleDbOrTx = this.db,
    ) {
        const [vehicle] = await db
            .update(vehicles)
            .set({ ...data, updatedAt: new Date() })
            .where(and(eq(vehicles.id, id), eq(vehicles.ownerId, ownerId)))
            .returning();
        return vehicle;
    }

    /*
     * Images, documents, and features for the given vehicles.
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
     * Next sort_order for this vehicle. The caller holds the vehicle row lock
     * so two inserts cannot take the same value. The unique index is the backstop.
     */
    async nextImageSortOrder(
        vehicleId: string,
        tx: DrizzleDbOrTx,
    ): Promise<number> {
        const [row] = await tx
            .select({
                value: sql<number>`coalesce(max(${vehicleImages.sortOrder}), -1)::int`,
            })
            .from(vehicleImages)
            .where(eq(vehicleImages.vehicleId, vehicleId));
        return Number(row?.value ?? -1) + 1;
    }

    /*
     * Clears every primary flag on this vehicle. The partial unique index
     * allows only one is_primary row, so this runs before markPrimary.
     */
    async clearPrimaryImages(vehicleId: string, tx: DrizzleDbOrTx) {
        await tx
            .update(vehicleImages)
            .set({ isPrimary: false })
            .where(eq(vehicleImages.vehicleId, vehicleId));
    }

    async insertImage(
        data: {
            vehicleId: string;
            storageKey: string;
            isPrimary: boolean;
            sortOrder: number;
        },
        tx: DrizzleDbOrTx,
    ) {
        const [image] = await tx.insert(vehicleImages).values(data).returning();
        return image;
    }

    /*
     * Locks one image of this vehicle for the rest of the service transaction.
     * A missing row means the image is not on this vehicle.
     */
    async lockImage(vehicleId: string, imageId: string, tx: DrizzleDbOrTx) {
        const [image] = await tx
            .select()
            .from(vehicleImages)
            .where(
                and(
                    eq(vehicleImages.id, imageId),
                    eq(vehicleImages.vehicleId, vehicleId),
                ),
            )
            .for('update');
        return image;
    }

    /*
     * Sets the locked image as the single primary. The caller has already
     * cleared other primary flags in the same transaction.
     */
    async markPrimary(imageId: string, tx: DrizzleDbOrTx) {
        const [image] = await tx
            .update(vehicleImages)
            .set({ isPrimary: true })
            .where(eq(vehicleImages.id, imageId))
            .returning();
        return image;
    }

    async deleteImage(vehicleId: string, imageId: string, tx: DrizzleDbOrTx) {
        const [image] = await tx
            .delete(vehicleImages)
            .where(
                and(
                    eq(vehicleImages.id, imageId),
                    eq(vehicleImages.vehicleId, vehicleId),
                ),
            )
            .returning();
        return image;
    }

    /*
     * Supersedes expired live rows of this type, then inserts.
     * A remaining live row is a conflict. The partial unique index is the
     * backstop if two transactions pass this check. The caller holds the
     * vehicle lock and passes the service transaction.
     */
    async insertDocument(
        data: typeof vehicleDocuments.$inferInsert,
        tx: DrizzleDbOrTx,
    ): Promise<InsertVehicleDocumentResult> {
        const live = and(
            eq(vehicleDocuments.vehicleId, data.vehicleId),
            eq(vehicleDocuments.documentType, data.documentType),
            inArray(vehicleDocuments.status, [
                'pending',
                'under_review',
                'verified',
            ]),
        );
        await tx
            .update(vehicleDocuments)
            .set({ status: 'superseded', updatedAt: new Date() })
            .where(and(live, lte(vehicleDocuments.expiresAt, sql`now()`)));
        const [existing] = await tx
            .select({ id: vehicleDocuments.id })
            .from(vehicleDocuments)
            .where(live);
        if (existing) return { outcome: 'conflict' };
        const [document] = await tx
            .insert(vehicleDocuments)
            .values(data)
            .returning();
        return { outcome: 'created', document };
    }

    async findMasterFeatures(ids: string[], tx: DrizzleDbOrTx) {
        if (!ids.length) return [];
        return tx
            .select({
                id: masterFeatures.id,
                isActive: masterFeatures.isActive,
            })
            .from(masterFeatures)
            .where(inArray(masterFeatures.id, ids))
            .for('share');
    }

    /*
     * Deletes this vehicle's feature rows so the replacement set can be
     * inserted in the same service transaction.
     */
    async deleteFeatures(vehicleId: string, tx: DrizzleDbOrTx) {
        await tx
            .delete(vehicleExtrasFeatures)
            .where(eq(vehicleExtrasFeatures.vehicleId, vehicleId));
    }

    /*
     * Inserts the replacement feature rows. The caller already removed the
     * previous set in this transaction.
     */
    async insertFeatures(
        features: Array<typeof vehicleExtrasFeatures.$inferInsert>,
        tx: DrizzleDbOrTx,
    ) {
        return tx.insert(vehicleExtrasFeatures).values(features).returning();
    }

    async createBlock(
        vehicleId: string,
        createdBy: string,
        startsAt: Date,
        endsAt: Date,
        reason: string | undefined,
        db: DrizzleDbOrTx = this.db,
    ) {
        const [block] = await db
            .insert(vehicleAvailabilityBlocks)
            .values({ vehicleId, createdBy, startsAt, endsAt, reason })
            .returning();
        return block;
    }

    listBlocks(vehicleId: string, db: DrizzleDbOrTx = this.db) {
        return db
            .select()
            .from(vehicleAvailabilityBlocks)
            .where(eq(vehicleAvailabilityBlocks.vehicleId, vehicleId));
    }

    async deleteBlock(
        vehicleId: string,
        blockId: string,
        db: DrizzleDbOrTx = this.db,
    ) {
        const [block] = await db
            .delete(vehicleAvailabilityBlocks)
            .where(
                and(
                    eq(vehicleAvailabilityBlocks.id, blockId),
                    eq(vehicleAvailabilityBlocks.vehicleId, vehicleId),
                ),
            )
            .returning();
        return block;
    }

    listBookings(ownerId: string, db: DrizzleDbOrTx = this.db) {
        return db
            .select({ booking: bookings, vehicle: vehicles })
            .from(bookings)
            .innerJoin(vehicles, eq(bookings.vehicleId, vehicles.id))
            .where(eq(vehicles.ownerId, ownerId));
    }
}
