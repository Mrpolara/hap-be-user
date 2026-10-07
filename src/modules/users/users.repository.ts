// src/modules/users/users.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import { users } from '@/database/schema';

import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import type { NewUser, User } from '@/database/types';

/**
 * Provides database operations for users.
 *
 * Encapsulates user queries and mutations while supporting both the
 * default database connection and transaction-scoped database instances.
 */
@Injectable()
export class UsersRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Finds a user by their unique identifier.
     *
     * @param userId Unique user identifier.
     * @param db Database instance or transaction to execute the query against.
     * @returns The matching user, if found.
     */
    async findById(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        return db.query.users.findFirst({
            where: eq(users.id, userId),
        });
    }

    /**
     * Finds a user by their email address.
     *
     * @param email User email address.
     * @param db Database instance or transaction to execute the query against.
     * @returns The matching user, if found.
     */
    async findByEmail(
        email: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        return db.query.users.findFirst({
            where: eq(users.email, email),
        });
    }

    /**
     * Finds a user by their E.164 phone number.
     *
     * @param phoneE164 Phone number in E.164 format.
     * @param db Database instance or transaction to execute the query against.
     * @returns The matching user, if found.
     */
    async findByPhoneE164(
        phoneE164: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        return db.query.users.findFirst({
            where: eq(users.phoneE164, phoneE164),
        });
    }

    /**
     * Creates a new user record.
     *
     * @param data User data to persist.
     * @param db Database instance or transaction to execute the insert against.
     * @returns The newly created user.
     */
    async createUser(
        data: NewUser,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User> {
        const [user] = await db.insert(users).values(data).returning();

        return user;
    }

    /**
     * Updates the editable profile fields of a user.
     *
     * @param userId Unique user identifier.
     * @param data Profile fields to update.
     * @param db Database connection or transaction to use.
     * @returns The updated user, if the user exists.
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
            .where(eq(users.id, userId))
            .returning();

        return user;
    }

    /**
     * Finds a user by phone number or creates one when no matching user exists.
     *
     * Uses the phone E.164 unique constraint to safely handle concurrent
     * requests attempting to create the same user.
     *
     * @param data Normalized phone identity used to find or create the user.
     * @param db Database connection or transaction to use.
     * @returns The existing or newly created user.
     */
    // src/modules/users/users.repository.ts

    async findOrCreateByPhone(
        phone: {
            countryCode: string;
            phoneNumber: string;
            phoneE164: string;
        },
        db: DrizzleDbOrTx = this.db,
    ): Promise<User> {
        const [createdUser] = await db
            .insert(users)
            .values({
                language: null,
                countryCode: phone.countryCode,
                phoneNumber: phone.phoneNumber,
                phoneE164: phone.phoneE164,
            })
            .onConflictDoNothing({
                target: users.phoneE164,
            })
            .returning();

        if (createdUser) return createdUser;

        const existingUser = await this.findByPhoneE164(phone.phoneE164, db);

        if (!existingUser) throw new Error('Failed to create or retrieve user');

        return existingUser;
    }
}
