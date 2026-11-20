import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { favorites, vehicles } from '@/database/schema';

export type FavoriteListRow = {
    vehicleId: string;
    createdAt: Date;
    brand: string;
    model: string;
    dailyRate: string;
    vehicleType: string;
    vehicleStatus: string;
};

/*
 * Favorite persistence. Writes stay on the transaction the service passes.
 * Discovery reads favorites separately and is not changed here.
 */
@Injectable()
export class FavoritesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}
    /*
     * Active vehicles only. Inactive or missing rows return undefined.
     */
    async findActiveVehicle(
        vehicleId: string,
        db: DrizzleDbOrTx,
    ): Promise<{ id: string } | undefined> {
        const [row] = await db
            .select({ id: vehicles.id })
            .from(vehicles)
            .where(
                and(eq(vehicles.id, vehicleId), eq(vehicles.status, 'active')),
            );
        return row;
    }

    async insert(
        userId: string,
        vehicleId: string,
        db: DrizzleDbOrTx,
    ): Promise<void> {
        await db.insert(favorites).values({ userId, vehicleId });
    }

    /*
     * Deletes only the caller pair. Row count tells the service whether the
     * favorite existed.
     */
    async remove(
        userId: string,
        vehicleId: string,
        db: DrizzleDbOrTx,
    ): Promise<number> {
        const rows = await db
            .delete(favorites)
            .where(
                and(
                    eq(favorites.userId, userId),
                    eq(favorites.vehicleId, vehicleId),
                ),
            )
            .returning({ vehicleId: favorites.vehicleId });
        return rows.length;
    }

    async listForUser(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<FavoriteListRow[]> {
        return db
            .select({
                vehicleId: favorites.vehicleId,
                createdAt: favorites.createdAt,
                brand: vehicles.brand,
                model: vehicles.model,
                dailyRate: vehicles.dailyRate,
                vehicleType: vehicles.vehicleType,
                vehicleStatus: vehicles.status,
            })
            .from(favorites)
            .innerJoin(vehicles, eq(vehicles.id, favorites.vehicleId))
            .where(eq(favorites.userId, userId))
            .orderBy(desc(favorites.createdAt));
    }
}
