// src/database/schema/sessions.ts

import { index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

import { users } from './users';

export const sessions = pgTable(
    'sessions',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, {
                onDelete: 'cascade',
            }),

        refreshTokenHash: varchar('refresh_token_hash', {
            length: 255,
        }).notNull(),

        deviceId: varchar('device_id', {
            length: 255,
        }),

        deviceName: varchar('device_name', {
            length: 255,
        }),

        lastUsedAt: timestamp('last_used_at', {
            withTimezone: true,
        }),

        expiresAt: timestamp('expires_at', {
            withTimezone: true,
        }).notNull(),

        revokedAt: timestamp('revoked_at', {
            withTimezone: true,
        }),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),

        updatedAt: timestamp('updated_at', {
            withTimezone: true,
        }),
    },
    (table) => [index('sessions_user_id_idx').on(table.userId)],
);
