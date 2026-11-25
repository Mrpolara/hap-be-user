import {
    index,
    integer,
    pgTable,
    timestamp,
    varchar,
} from 'drizzle-orm/pg-core';

export const authRateLimits = pgTable(
    'auth_rate_limits',
    {
        key: varchar('key', { length: 64 }).primaryKey(),
        attempts: integer('attempts').notNull(),
        expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    },
    (table) => [index('auth_rate_limits_expires_at_idx').on(table.expiresAt)],
);
