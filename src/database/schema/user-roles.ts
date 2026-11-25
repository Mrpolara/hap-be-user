/*
 * Role grants. revoked_at means the role is no longer held.
 * JWT access tokens do not carry roles. The session lookup used by RolesGuard
 * counts a role only while revoked_at is null, so revocation applies on the
 * next request without a new login.
 */
import { pgTable, uuid, timestamp, primaryKey } from 'drizzle-orm/pg-core';
import { users } from './users';
import { userRoleEnum } from './enums';
export const userRoles = pgTable(
    'user_roles',
    {
        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'restrict' }),
        role: userRoleEnum('role').notNull(),
        grantedAt: timestamp('granted_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        grantedBy: uuid('granted_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        revokedAt: timestamp('revoked_at', { withTimezone: true }),
    },
    (table) => [primaryKey({ columns: [table.userId, table.role] })],
);
