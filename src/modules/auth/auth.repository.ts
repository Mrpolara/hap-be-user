// src/modules/auth/auth.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import { userAuthIdentities } from '@/database/schema';

import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import type {
    AuthProvider,
    NewUserAuthIdentity,
    UserAuthIdentity,
} from '@/database/types';

/**
 * Handles database operations related to user authentication identities.
 *
 * Authentication identities map external authentication providers
 * to internal HAP users.
 */
@Injectable()
export class AuthRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Finds an authentication identity by provider and provider subject.
     *
     * The provider subject is the unique identifier assigned to the user
     * by the external authentication provider.
     *
     * @param provider Authentication provider.
     * @param providerSubject Provider-specific user identifier.
     * @param db Database connection or transaction.
     * @returns The matching authentication identity, if found.
     */
    async findIdentity(
        provider: AuthProvider,
        providerSubject: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserAuthIdentity | undefined> {
        return db.query.userAuthIdentities.findFirst({
            where: and(
                eq(userAuthIdentities.provider, provider),
                eq(userAuthIdentities.providerSubject, providerSubject),
            ),
        });
    }

    /**
     * Creates a new authentication identity for a user.
     *
     * @param data Authentication identity data to persist.
     * @param db Database connection or transaction.
     * @returns The newly created authentication identity.
     */
    async createIdentity(
        data: NewUserAuthIdentity,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserAuthIdentity> {
        const [identity] = await db
            .insert(userAuthIdentities)
            .values(data)
            .returning();

        return identity;
    }
}
