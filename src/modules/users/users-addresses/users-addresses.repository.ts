// src/modules/users/users-addresses/users-addresses.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { userAddresses, users } from '@/database/schema';
import type { UserAddress, NewUserAddress } from '@/database/types';

/**
 * Provides database operations for user addresses.
 *
 * This repository is responsible only for persistence and does not
 * contain user-facing business logic.
 */
@Injectable()
export class UsersAddressesRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Retrieves all addresses belonging to a user.
     *
     * Results are ordered from newest to oldest based on creation time.
     *
     * @param userId User profile ID.
     * @param db Database connection or transaction to use.
     * @returns All addresses belonging to the user.
     */
    async findByUserId(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserAddress[]> {
        return db
            .select()
            .from(userAddresses)
            .where(eq(userAddresses.userId, userId))
            .orderBy(desc(userAddresses.createdAt));
    }

    /**
     * Creates a new user address.
     *
     * @param data User address data including the user ID.
     * @param db Database connection or transaction to use.
     * @returns The newly created user address.
     */
    async create(
        data: NewUserAddress,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserAddress> {
        return db.transaction(async (tx) => {
            await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.id, data.userId))
                .for('update');
            if (data.isDefault) {
                await tx
                    .update(userAddresses)
                    .set({ isDefault: false })
                    .where(
                        and(
                            eq(userAddresses.userId, data.userId),
                            eq(userAddresses.isDefault, true),
                        ),
                    );
            }
            const [address] = await tx
                .insert(userAddresses)
                .values(data)
                .returning();
            return address;
        });
    }
}
