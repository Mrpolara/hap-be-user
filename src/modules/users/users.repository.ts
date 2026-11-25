import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';
import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { sessions, userRoles, users } from '@/database/schema';
import type { NewUser, User } from '@/database/types';

/*
 * User persistence. Soft-delete and session revocation share the transaction
 * the service opens. This repository does not remove KYC rows or the phone.
 */
@Injectable()
export class UsersRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Login is refused when the row is missing, not active, or soft-deleted.
     * Callers map that refusal to 403. deleted_at is not a separate status.
     */
    async isSuspended(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<boolean> {
        const user = await this.findById(userId, db);
        return !user || user.status !== 'active' || user.deletedAt !== null;
    }

    /*
     * Active grants only. revoked_at rows stay as history and are not roles.
     */
    async findRoles(userId: string, db: DrizzleDbOrTx = this.db) {
        const rows = await db
            .select({ role: userRoles.role })
            .from(userRoles)
            .where(
                and(eq(userRoles.userId, userId), isNull(userRoles.revokedAt)),
            );
        return rows.map((row) => row.role);
    }

    async findById(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        return db.query.users.findFirst({
            where: eq(users.id, userId),
        });
    }

    async findByEmail(
        email: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        return db.query.users.findFirst({
            where: sql`lower(${users.email}) = lower(${email})`,
        });
    }

    async findByPhoneE164(
        phoneE164: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        return db.query.users.findFirst({
            where: eq(users.phoneE164, phoneE164),
        });
    }

    async createUser(
        data: NewUser,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User> {
        const [user] = await db.insert(users).values(data).returning();
        return user;
    }

    /*
     * Profile edits do not apply to a soft-deleted row and do not change
     * deleted_at or lawful_hold_reason.
     */
    async updateProfile(
        userId: string,
        data: {
            firstName?: string;
            lastName?: string;
            profilePicture?: string;
            language?: string;
        },
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        const [user] = await db
            .update(users)
            .set({
                ...data,
                updatedAt: new Date(),
            })
            .where(and(eq(users.id, userId), isNull(users.deletedAt)))
            .returning();
        return user;
    }

    /*
     * Locks the user, sets deleted_at once, and revokes open sessions.
     * A repeat call keeps the original deleted_at so retention is not extended.
     * Returns undefined when the user row does not exist.
     */
    async softDelete(
        userId: string,
        tx: DrizzleDbOrTx,
    ): Promise<Date | undefined> {
        const [locked] = await tx
            .select({ deletedAt: users.deletedAt })
            .from(users)
            .where(eq(users.id, userId))
            .for('update');
        if (!locked) return undefined;
        const deletedAt = locked.deletedAt ?? new Date();
        if (!locked.deletedAt) {
            await tx
                .update(users)
                .set({ deletedAt, updatedAt: deletedAt })
                .where(eq(users.id, userId));
        }
        await tx
            .update(sessions)
            .set({ revokedAt: new Date(), updatedAt: new Date() })
            .where(
                and(eq(sessions.userId, userId), isNull(sessions.revokedAt)),
            );
        return deletedAt;
    }

    /*
     * The phone unique index absorbs a concurrent insert. The existing row,
     * including a soft-deleted one, is returned instead of a second account.
     */
    async findOrCreateByPhone(
        phone: {
            countryCode: string;
            phoneNumber: string;
            phoneE164: string;
        },
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ user: User; created: boolean }> {
        const [createdUser] = await db
            .insert(users)
            .values({
                phoneVerifiedAt: new Date(),
                phoneE164: phone.phoneE164,
            })
            .onConflictDoNothing({
                target: users.phoneE164,
            })
            .returning();
        if (createdUser) {
            await db
                .insert(userRoles)
                .values({ userId: createdUser.id, role: 'customer' });
            return { user: createdUser, created: true };
        }
        const existingUser = await this.findByPhoneE164(phone.phoneE164, db);
        if (!existingUser) throw new PersistenceInvariantException();
        return { user: existingUser, created: false };
    }
}
