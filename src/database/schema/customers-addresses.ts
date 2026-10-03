// src/database/schema/customer-addresses.ts

import {
    boolean,
    index,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { customers } from './customers';

export const customerAddresses = pgTable(
    'customer_addresses',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        customerId: uuid('customer_id')
            .notNull()
            .references(() => customers.id, {
                onDelete: 'cascade',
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
            .notNull(),
    },
    (table) => [
        index('customer_addresses_customer_id_idx').on(table.customerId),
    ],
);
