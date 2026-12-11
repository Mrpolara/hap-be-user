import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    ilike,
    inArray,
    isNull,
    or,
    sql,
    type SQL,
} from 'drizzle-orm';

import type { AdminSortOrder } from '@/common/http/admin-list-query.dto';
import { escapeIlike, isUuid } from '@/common/http/admin-list-search';
import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { auditLogs, sessions, userRoles, users } from '@/database/schema';
import type { User, UserRole } from '@/database/types';

import type { AdminStaffRole } from './dto/admin-role.request.dto';
import type { AdminStaffSortBy } from './dto/list-admin-staff.query.dto';

export type AdminStaffListFilter = {
    role?: AdminStaffRole;
    q?: string;
    sortBy: AdminStaffSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

export type AdminStaffListRow = {
    user: User;
    roles: UserRole[];
    grantedAt: Date;
};

/*
 * Persistence for admin user lifecycle: suspend, staff roles, session revoke.
 * Multi-writes always take the service transaction.
 */
@Injectable()
export class AdminUsersRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async lockUser(
        userId: string,
        tx: DrizzleDbOrTx,
    ): Promise<User | undefined> {
        const [row] = await tx
            .select()
            .from(users)
            .where(and(eq(users.id, userId), isNull(users.deletedAt)))
            .for('update');
        return row;
    }

    /*
     * Suspends an active user and revokes open sessions in the same transaction.
     * Already suspended rows keep the original suspended_at.
     */
    async suspend(
        actorId: string,
        userId: string,
        reason: string | null,
        tx: DrizzleDbOrTx,
    ): Promise<User | undefined> {
        const now = new Date();
        const [user] = await tx
            .update(users)
            .set({
                status: 'suspended',
                suspendedReason: reason,
                suspendedAt: now,
                updatedAt: now,
            })
            .where(
                and(
                    eq(users.id, userId),
                    eq(users.status, 'active'),
                    isNull(users.deletedAt),
                ),
            )
            .returning();
        if (!user) return undefined;
        await tx
            .update(sessions)
            .set({ revokedAt: now, updatedAt: now })
            .where(
                and(eq(sessions.userId, userId), isNull(sessions.revokedAt)),
            );
        await tx.insert(auditLogs).values({
            actorId,
            action: 'user.suspended',
            entityType: 'user',
            entityId: userId,
            metadata: reason ? { reason } : null,
        });
        return user;
    }

    /*
     * Restores a suspended user. Sessions stay revoked; the user must log in again.
     */
    async unsuspend(
        actorId: string,
        userId: string,
        tx: DrizzleDbOrTx,
    ): Promise<User | undefined> {
        const now = new Date();
        const [user] = await tx
            .update(users)
            .set({
                status: 'active',
                suspendedReason: null,
                suspendedAt: null,
                updatedAt: now,
            })
            .where(
                and(
                    eq(users.id, userId),
                    eq(users.status, 'suspended'),
                    isNull(users.deletedAt),
                ),
            )
            .returning();
        if (!user) return undefined;
        await tx.insert(auditLogs).values({
            actorId,
            action: 'user.unsuspended',
            entityType: 'user',
            entityId: userId,
            metadata: null,
        });
        return user;
    }

    /*
     * Grants platform_admin or sub_admin. ON CONFLICT clears revoked_at so a
     * re-grant restores the same primary key row (matches seed:admin).
     */
    async grantStaffRole(
        actorId: string,
        userId: string,
        role: AdminStaffRole,
        tx: DrizzleDbOrTx,
    ): Promise<void> {
        await tx
            .insert(userRoles)
            .values({
                userId,
                role,
                grantedBy: actorId,
                grantedAt: new Date(),
                revokedAt: null,
            })
            .onConflictDoUpdate({
                target: [userRoles.userId, userRoles.role],
                set: {
                    revokedAt: null,
                    grantedBy: actorId,
                    grantedAt: new Date(),
                },
            });
        await tx.insert(auditLogs).values({
            actorId,
            action: 'user_role.granted',
            entityType: 'user',
            entityId: userId,
            metadata: { role },
        });
    }

    /*
     * Soft-revokes a staff role. JWT roles reload from DB on the next request.
     */
    async revokeStaffRole(
        actorId: string,
        userId: string,
        role: AdminStaffRole,
        tx: DrizzleDbOrTx,
    ): Promise<boolean> {
        const now = new Date();
        const [row] = await tx
            .update(userRoles)
            .set({ revokedAt: now })
            .where(
                and(
                    eq(userRoles.userId, userId),
                    eq(userRoles.role, role),
                    isNull(userRoles.revokedAt),
                ),
            )
            .returning({ userId: userRoles.userId });
        if (!row) return false;
        await tx.insert(auditLogs).values({
            actorId,
            action: 'user_role.revoked',
            entityType: 'user',
            entityId: userId,
            metadata: { role },
        });
        return true;
    }

    async findActiveRoles(
        userId: string,
        tx: DrizzleDbOrTx,
    ): Promise<UserRole[]> {
        const rows = await tx
            .select({ role: userRoles.role })
            .from(userRoles)
            .where(
                and(eq(userRoles.userId, userId), isNull(userRoles.revokedAt)),
            );
        return rows.map((row) => row.role);
    }

    async countActivePlatformAdmins(tx: DrizzleDbOrTx): Promise<number> {
        const [row] = await tx
            .select({ total: count() })
            .from(userRoles)
            .innerJoin(
                users,
                and(
                    eq(users.id, userRoles.userId),
                    isNull(users.deletedAt),
                    eq(users.status, 'active'),
                ),
            )
            .where(
                and(
                    eq(userRoles.role, 'platform_admin'),
                    isNull(userRoles.revokedAt),
                ),
            );
        return Number(row?.total ?? 0);
    }

    async listStaff(
        filter: AdminStaffListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: AdminStaffListRow[]; total: number }> {
        const roles: AdminStaffRole[] = filter.role
            ? [filter.role]
            : ['platform_admin', 'sub_admin'];
        const where = this.staffWhere(filter, roles);
        const order = this.staffOrder(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count(sql`DISTINCT ${users.id}`) })
            .from(users)
            .innerJoin(
                userRoles,
                and(
                    eq(userRoles.userId, users.id),
                    inArray(userRoles.role, roles),
                    isNull(userRoles.revokedAt),
                ),
            )
            .where(where);
        const rows = await db
            .select({
                user: users,
                grantedAt: sql<Date>`max(${userRoles.grantedAt})`,
                roles: sql<UserRole[]>`coalesce(
                    (
                        SELECT json_agg(r.role ORDER BY r.role)
                        FROM user_roles r
                        WHERE r.user_id = ${users.id}
                          AND r.revoked_at IS NULL
                          AND r.role IN ('platform_admin', 'sub_admin')
                    ),
                    '[]'::json
                )`,
            })
            .from(users)
            .innerJoin(
                userRoles,
                and(
                    eq(userRoles.userId, users.id),
                    inArray(userRoles.role, roles),
                    isNull(userRoles.revokedAt),
                ),
            )
            .where(where)
            .groupBy(users.id)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows: rows.map((row) => ({
                user: row.user,
                roles: row.roles,
                grantedAt: row.grantedAt,
            })),
            total: Number(totalRow?.total ?? 0),
        };
    }

    private staffWhere(
        filter: AdminStaffListFilter,
        _roles: AdminStaffRole[],
    ): SQL | undefined {
        const parts: SQL[] = [isNull(users.deletedAt)];
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [
                ilike(users.phoneE164, pattern),
                ilike(users.firstName, pattern),
                ilike(users.lastName, pattern),
            ];
            if (isUuid(filter.q)) {
                searchParts.unshift(eq(users.id, filter.q));
            }
            parts.push(or(...searchParts)!);
        }
        return and(...parts);
    }

    private staffOrder(sortBy: AdminStaffSortBy, sortOrder: AdminSortOrder) {
        const column = {
            grantedAt: sql`max(${userRoles.grantedAt})`,
            createdAt: users.createdAt,
            phoneE164: users.phoneE164,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(users.id)] as const;
    }
}
