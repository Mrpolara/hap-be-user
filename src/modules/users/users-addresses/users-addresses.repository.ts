import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { userAddresses, users } from '@/database/schema';
import type { NewUserAddress, UserAddress } from '@/database/types';

/*
 * Address persistence. The default-address swap runs on the transaction the
 * service passes. This repository does not open that transaction.
 */
@Injectable()
export class UsersAddressesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Read of the caller's addresses. Does not update rows.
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

    /*
     * Locks the user, clears another default when this row is default, then
     * inserts. The partial unique index is the backstop for one default.
     */
    async create(
        data: NewUserAddress,
        tx: DrizzleDbOrTx,
    ): Promise<UserAddress> {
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
    }
}
