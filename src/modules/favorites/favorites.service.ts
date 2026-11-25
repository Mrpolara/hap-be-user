import { Injectable } from '@nestjs/common';

import {
    ConflictError,
    NotFoundError,
} from '@/common/exceptions/domain.exception';
import { postgresUniqueViolation } from '@/common/persistence/postgres-error';
import { DatabaseTransaction } from '@/database/database-transaction.service';

import {
    toFavoriteListItemView,
    type FavoriteListItemView,
} from './favorite.mapper';
import { FavoritesRepository } from './favorites.repository';

export type FavoriteMutationView = { vehicleId: string };

/*
 * Caller-scoped favorites. Add requires an active vehicle. Duplicate pairs
 * map to ConflictError. Remove is limited to the caller row.
 */
@Injectable()
export class FavoritesService {
    constructor(
        private readonly database: DatabaseTransaction,
        private readonly favorites: FavoritesRepository,
    ) {}

    /*
     * Inserts one favorite when the vehicle is active. The pair unique
     * constraint is the race backstop after the active-vehicle check.
     */
    async add(
        userId: string,
        vehicleId: string,
    ): Promise<FavoriteMutationView> {
        try {
            await this.database.transaction(async (tx) => {
                const vehicle = await this.favorites.findActiveVehicle(
                    vehicleId,
                    tx,
                );
                if (!vehicle) throw new NotFoundError('Vehicle not found');
                await this.favorites.insert(userId, vehicleId, tx);
            });
        } catch (error) {
            if (
                postgresUniqueViolation(error) ===
                'favorites_user_id_vehicle_id_pk'
            ) {
                throw new ConflictError('Vehicle is already favorited');
            }
            throw error;
        }
        return { vehicleId };
    }

    /*
     * Removes the caller favorite. Another user's row is unreachable and
     * reports NotFoundError.
     */
    async remove(
        userId: string,
        vehicleId: string,
    ): Promise<FavoriteMutationView> {
        const removed = await this.database.transaction((tx) =>
            this.favorites.remove(userId, vehicleId, tx),
        );
        if (removed === 0) throw new NotFoundError('Favorite not found');
        return { vehicleId };
    }

    /*
     * Lists the caller favorites newest first. Inactive vehicles stay visible
     * so the customer can see a delisted favorite.
     */
    async list(userId: string): Promise<FavoriteListItemView[]> {
        const rows = await this.favorites.listForUser(userId);
        return rows.map(toFavoriteListItemView);
    }
}
