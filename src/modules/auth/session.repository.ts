// src/modules/auth/session.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { sessions } from '@/database/schema';
import type { NewSession, Session } from '@/database/types';

@Injectable()
export class SessionRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    async createSession(
        data: NewSession,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session> {
        const [session] = await db.insert(sessions).values(data).returning();

        return session;
    }

    async findById(
        sessionId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session | undefined> {
        return db.query.sessions.findFirst({
            where: eq(sessions.id, sessionId),
        });
    }

    async findActiveById(
        sessionId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session | undefined> {
        return db.query.sessions.findFirst({
            where: and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)),
        });
    }

    async rotateRefreshToken(
        sessionId: string,
        currentRefreshTokenHash: string,
        newRefreshTokenHash: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session | undefined> {
        const [session] = await db
            .update(sessions)
            .set({
                refreshTokenHash: newRefreshTokenHash,
                lastUsedAt: new Date(),
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(sessions.id, sessionId),
                    eq(sessions.refreshTokenHash, currentRefreshTokenHash),
                    isNull(sessions.revokedAt),
                ),
            )
            .returning();

        return session;
    }

    async revokeSession(
        sessionId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session | undefined> {
        const [session] = await db
            .update(sessions)
            .set({
                revokedAt: new Date(),
                updatedAt: new Date(),
            })
            .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)))
            .returning();

        return session;
    }

    async revokeAllUserSessions(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<void> {
        await db
            .update(sessions)
            .set({
                revokedAt: new Date(),
                updatedAt: new Date(),
            })
            .where(
                and(eq(sessions.userId, userId), isNull(sessions.revokedAt)),
            );
    }
}
