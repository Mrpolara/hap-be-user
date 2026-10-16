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
