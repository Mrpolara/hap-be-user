// src/database/schema/owners.ts

import {
    index,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { ownerStatusEnum, verificationStatusEnum } from './enums';

import { users } from './users';

export const owners = pgTable(
    'owners',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, {
                onDelete: 'cascade',
            }),

        displayName: varchar('display_name', {
            length: 150,
        }).notNull(),

        status: ownerStatusEnum('status').default('pending').notNull(),

        verificationStatus: verificationStatusEnum('verification_status')
            .default('pending')
            .notNull(),

        verifiedAt: timestamp('verified_at', {
            withTimezone: true,
        }),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),

        updatedAt: timestamp('updated_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        uniqueIndex('owner_user_id_idx').on(table.userId),

        index('owner_status_idx').on(table.status),
    ],
);
