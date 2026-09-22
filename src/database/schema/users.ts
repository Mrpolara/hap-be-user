// src/database/schema/users.ts

import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
    id: uuid('id').defaultRandom().primaryKey(),

    firstName: varchar('first_name', {
        length: 100,
    }),

    lastName: varchar('last_name', {
        length: 100,
    }),

    language: varchar('language', {
        length: 10,
    }).default('eng'),

    countryCode: varchar('country_code', { length: 4 }),
    phoneNumber: varchar('phone_number', { length: 20 }),
    phoneE164: varchar('phone_e164', { length: 20 }),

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
});
