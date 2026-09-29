// src/modules/users/user-auth-identity.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { userAuthIdentities } from '@/database/schema';
import type {
    AuthProvider,
    NewUserAuthIdentity,
    UserAuthIdentity,
} from '@/database/types';

/**
 * Provides database operations for user authentication identities.
 *
 * Supports looking up identities by authentication provider and provider
 * subject, and creating new authentication identity records.
 */
@Injectable()
export class UserAuthIdentityRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Finds an authentication identity by provider and provider subject.
     *
     * @param provider Authentication provider associated with the identity.
     * @param providerSubject Unique subject identifier from the provider.
     * @param db Database instance or transaction to execute the query against.
     * @returns The matching authentication identity, if found.
     */
    async findByProviderSubject(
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
     * Creates a new user authentication identity.
     *
     * @param data Authentication identity data to persist.
     * @param db Database instance or transaction to execute the insert against.
     * @returns The newly created authentication identity.
     */
    async create(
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
