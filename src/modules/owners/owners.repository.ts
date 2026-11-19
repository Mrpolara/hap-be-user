import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { ownerProfiles, userRoles } from '@/database/schema';

@Injectable()
export class OwnersRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async findByUserId(userId: string, db: DrizzleDbOrTx = this.db) {
        return db.query.ownerProfiles.findFirst({
            where: eq(ownerProfiles.userId, userId),
        });
    }

    async create(
        userId: string,
        displayName: string,
        db: DrizzleDbOrTx = this.db,
    ) {
        const [profile] = await db
            .insert(ownerProfiles)
            .values({ userId, displayName })
            .onConflictDoNothing()
            .returning();
        return profile;
    }

    /*
     * Inserts the owner role. The service calls this inside the same transaction
     * as profile creation so a profile cannot commit without the role.
     */
    async grantOwnerRole(userId: string, db: DrizzleDbOrTx = this.db) {
        await db
            .insert(userRoles)
            .values({ userId, role: 'owner' })
            .onConflictDoNothing();
    }

    async update(
        userId: string,
        data: { displayName?: string; payoutAccountRef?: string },
        db: DrizzleDbOrTx = this.db,
    ) {
        const [profile] = await db
            .update(ownerProfiles)
            .set({ ...data, updatedAt: new Date() })
            .where(eq(ownerProfiles.userId, userId))
            .returning();
        return profile;
    }
}
