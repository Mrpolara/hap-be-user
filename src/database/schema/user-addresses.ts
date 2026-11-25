/*
 * One default address per user. The partial unique index
 * user_addresses_user_id_is_default_idx allows many non-default rows and one
 * is_default row. Clearing the previous default and inserting the new one
 * share the transaction the address service opens.
 */
import { sql } from 'drizzle-orm';
import {
    boolean,
    index,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users';

export const userAddresses = pgTable(
    'user_addresses',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, {
                onDelete: 'restrict',
            }),

        addressLine1: varchar('address_line_1', {
            length: 255,
        }).notNull(),

        addressLine2: varchar('address_line_2', {
            length: 255,
        }),

        city: varchar('city', {
            length: 100,
        }).notNull(),

        state: varchar('state', {
            length: 100,
        }).notNull(),

        postalCode: varchar('postal_code', {
            length: 20,
        }).notNull(),

        country: varchar('country', {
            length: 100,
        })
            .default('India')
            .notNull(),

        isDefault: boolean('is_default').default(false).notNull(),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),

        updatedAt: timestamp('updated_at', {
            withTimezone: true,
        })
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        index('user_addresses_user_id_idx').on(table.userId),
        uniqueIndex('user_addresses_user_id_is_default_idx')
            .on(table.userId)
            .where(sql`${table.isDefault}`),
    ],
);
