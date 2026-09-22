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

@Injectable()
export class AuthRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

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
