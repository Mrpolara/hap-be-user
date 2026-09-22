// src/database/schema/user-auth-identities.ts

import {
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { authProviderEnum } from './enums';
import { users } from './users';

export const userAuthIdentities = pgTable(
    'user_auth_identities',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),

        provider: authProviderEnum('provider').notNull(),

        providerSubject: varchar('provider_subject', {
            length: 320,
        }).notNull(),

        identifier: varchar('identifier', {
            length: 320,
        }),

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
        uniqueIndex('user_auth_identities_provider_subject_idx').on(
            table.provider,
            table.providerSubject,
        ),

        uniqueIndex('user_auth_identities_user_provider_idx').on(
            table.userId,
            table.provider,
        ),
    ],
);
