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

/**
 * Handles database operations for authentication sessions.
 *
 * Provides session creation, lookup, refresh-token rotation,
 * and session revocation operations.
 */
@Injectable()
export class SessionRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Creates a new authentication session.
     *
     * @param data Session data to persist.
     * @param db Database connection or transaction.
     * @returns The newly created session.
     */
    async createSession(
        data: NewSession,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session> {
        const [session] = await db.insert(sessions).values(data).returning();

        return session;
    }

    /**
     * Finds an authentication session by its ID.
     *
     * @param sessionId Session ID to search for.
     * @param db Database connection or transaction.
     * @returns The session when found, otherwise undefined.
     */
    async findById(
        sessionId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Session | undefined> {
        return db.query.sessions.findFirst({
            where: eq(sessions.id, sessionId),
        });
    }

    /**
     * Finds an unexpired session that has not been revoked.
     *
     * @param sessionId Session ID to search for.
     * @param db Database connection or transaction.
     * @returns The active session when found, otherwise undefined.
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

    /**
     * Rotates the refresh-token hash for an active session.
     *
     * The current hash is included in the update condition so that
     * an already-used refresh token revokes the session atomically.
     *
     * @param sessionId Session ID to update.
     * @param currentRefreshTokenHash Existing refresh-token hash.
     * @param newRefreshTokenHash New refresh-token hash.
     * @param db Database connection or transaction.
     * @returns Updated session when rotation succeeds, otherwise undefined.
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
                // Return so the revocation commits before the service rejects the request.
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

    /**
     * Revokes a single active authentication session.
     *
     * @param sessionId Session ID to revoke.
     * @param db Database connection or transaction.
     * @returns Revoked session when found, otherwise undefined.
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

    /**
     * Revokes all active sessions belonging to a user.
     *
     * @param userId Internal HAP user ID.
     * @param db Database connection or transaction.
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
