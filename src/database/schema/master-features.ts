// src/database/schema/master-features.ts

import {
    boolean,
    index,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

export const masterFeatures = pgTable(
    'master_features',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        name: varchar('name', {
            length: 100,
        }).notNull(),

        description: varchar('description', {
            length: 500,
        }),

        isActive: boolean('is_active').default(true).notNull(),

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
    (table) => [index('extra_features_is_active_idx').on(table.isActive)],
);
