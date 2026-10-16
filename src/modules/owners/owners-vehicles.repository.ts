import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import {
    vehicleAvailabilityBlocks,
    bookings,
    vehicleDocuments,
    vehicleExtrasFeatures,
    vehicleImages,
    vehicles,
    masterFeatures,
} from '@/database/schema';
import type { NewVehicle, Vehicle } from '@/database/types';

@Injectable()
export class OwnersVehiclesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async create(
        data: NewVehicle,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Vehicle> {
        const [vehicle] = await db.insert(vehicles).values(data).returning();
        return vehicle;
    }

    async findOwned(id: string, ownerId: string, db: DrizzleDbOrTx = this.db) {
        return db.query.vehicles.findFirst({
            where: and(eq(vehicles.id, id), eq(vehicles.ownerId, ownerId)),
        });
    }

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

    async addImage(
        vehicleId: string,
        storageKey: string,
        isPrimary: boolean,
        db: DrizzleDbOrTx = this.db,
    ) {
        return db.transaction(async (tx) => {
            if (isPrimary)
                await tx
                    .update(vehicleImages)
                    .set({ isPrimary: false })
                    .where(eq(vehicleImages.vehicleId, vehicleId));
            const [image] = await tx
                .insert(vehicleImages)
                .values({ vehicleId, storageKey, isPrimary })
                .returning();
            return image;
        });
    }

    async addDocument(
        data: typeof vehicleDocuments.$inferInsert,
        db: DrizzleDbOrTx = this.db,
    ) {
        const [document] = await db
            .insert(vehicleDocuments)
            .values(data)
            .returning();
        return document;
    }

    async findArtifacts(vehicleId: string, db: DrizzleDbOrTx = this.db) {
        const [images, documents] = await Promise.all([
            db
                .select()
                .from(vehicleImages)
                .where(eq(vehicleImages.vehicleId, vehicleId)),
            db
                .select()
                .from(vehicleDocuments)
                .where(eq(vehicleDocuments.vehicleId, vehicleId)),
        ]);
        return { images, documents };
    }

    async createBlock(
        vehicleId: string,
        createdBy: string,
        startsAt: Date,
        endsAt: Date,
        reason: string | undefined,
    ) {
        const [block] = await this.db
            .insert(vehicleAvailabilityBlocks)
            .values({ vehicleId, createdBy, startsAt, endsAt, reason })
            .returning();
        return block;
    }

    async listBlocks(vehicleId: string) {
        return this.db
            .select()
            .from(vehicleAvailabilityBlocks)
            .where(eq(vehicleAvailabilityBlocks.vehicleId, vehicleId));
    }

    async deleteBlock(vehicleId: string, blockId: string) {
        const [block] = await this.db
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

    async deleteImage(vehicleId: string, imageId: string) {
        const [image] = await this.db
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

    async setPrimaryImage(vehicleId: string, imageId: string) {
        return this.db.transaction(async (tx) => {
            const [existing] = await tx
                .select({ id: vehicleImages.id })
                .from(vehicleImages)
                .where(
                    and(
                        eq(vehicleImages.id, imageId),
                        eq(vehicleImages.vehicleId, vehicleId),
                    ),
                )
                .for('update');
            if (!existing) return undefined;
            await tx
                .update(vehicleImages)
                .set({ isPrimary: false })
                .where(eq(vehicleImages.vehicleId, vehicleId));
            const [image] = await tx
                .update(vehicleImages)
                .set({ isPrimary: true })
                .where(eq(vehicleImages.id, imageId))
                .returning();
            return image;
        });
    }

    async replaceFeatures(
        vehicleId: string,
        features: Array<typeof vehicleExtrasFeatures.$inferInsert>,
    ) {
        return this.db.transaction(async (tx) => {
            const ids = features.map((feature) => feature.extraFeatureId);
            if (ids.length) {
                const active = await tx
                    .select({
                        id: masterFeatures.id,
                        isActive: masterFeatures.isActive,
                    })
                    .from(masterFeatures)
                    .where(inArray(masterFeatures.id, ids));
                if (
                    active.length !== new Set(ids).size ||
                    active.some((feature) => !feature.isActive)
                )
                    return null;
            }
            await tx
                .delete(vehicleExtrasFeatures)
                .where(eq(vehicleExtrasFeatures.vehicleId, vehicleId));
            if (!features.length) return [];
            return tx
                .insert(vehicleExtrasFeatures)
                .values(features)
                .returning();
        });
    }

    async listBookings(ownerId: string) {
        return this.db
            .select({ booking: bookings, vehicle: vehicles })
            .from(bookings)
            .innerJoin(vehicles, eq(bookings.vehicleId, vehicles.id))
            .where(eq(vehicles.ownerId, ownerId));
    }
}
