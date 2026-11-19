// src/modules/auth/session.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { sessions, users, userRoles } from '@/database/schema';
import type { NewSession, Session, UserRole } from '@/database/types';

/*
 * Session rows. An active session is unrevoked, unexpired, and belongs to a
 * user who is active and not soft-deleted. Roles on that read exclude revoked grants.
 */
@Injectable()
export class SessionRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /*
     * Inserts the session on the caller's connection so login can commit it
     * with user creation.
     */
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

    /*
     * Active means unrevoked, unexpired, user status active, and deleted_at null.
     * roles are the unrevoked grants. This is the RolesGuard source for the request.
     */
    async findActiveById(
        sessionId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<(Session & { roles: UserRole[] }) | undefined> {
        const [result] = await db
            .select({
                session: sessions,
                roles: sql<
                    UserRole[]
                >`coalesce(json_agg(${userRoles.role}) FILTER (WHERE ${userRoles.role} IS NOT NULL), '[]'::json)`,
            })
            .from(sessions)
            .innerJoin(users, eq(users.id, sessions.userId))
            .leftJoin(
                userRoles,
                and(
                    eq(userRoles.userId, users.id),
                    isNull(userRoles.revokedAt),
                ),
            )
            .where(
                and(
                    eq(sessions.id, sessionId),
                    isNull(sessions.revokedAt),
                    gt(sessions.expiresAt, sql`now()`),
                    eq(users.status, 'active'),
                    isNull(users.deletedAt),
                ),
            )
            .groupBy(sessions.id);
        return result ? { ...result.session, roles: result.roles } : undefined;
    }

    /*
     * Locks the session. A presented hash that is not the stored hash revokes
     * the session and returns undefined so the reuse cannot mint a new pair.
     */
    async rotateRefreshToken(
        sessionId: string,
        currentRefreshTokenHash: string,
        newRefreshTokenHash: string,
        expiresAt: Date,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session | undefined> {
        return db.transaction(async (tx) => {
            const [activeSession] = await tx
                .select()
                .from(sessions)
                .where(
                    and(
                        eq(sessions.id, sessionId),
                        isNull(sessions.revokedAt),
                        gt(sessions.expiresAt, sql`now()`),
                    ),
                )
                .for('update');
            if (!activeSession) return undefined;

            if (activeSession.refreshTokenHash !== currentRefreshTokenHash) {
                await this.revokeSession(sessionId, tx);
                /*
                 * Returning lets this transaction commit the revocation before
                 * the service rejects the reused refresh token.
                 */
                return undefined;
            }

            const [session] = await tx
                .update(sessions)
                .set({
                    refreshTokenHash: newRefreshTokenHash,
                    expiresAt,
                    lastUsedAt: new Date(),
                    updatedAt: new Date(),
                })
                .where(eq(sessions.id, sessionId))
                .returning();
            return session;
        });
    }

    /*
     * Sets revoked_at once. A second revoke does not move the timestamp.
     */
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

    /*
     * Revokes every still-open session for the user. Already revoked rows stay.
     */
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
