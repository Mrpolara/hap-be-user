// src/database/schema/users.ts

import {
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
    'users',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        firstName: varchar('first_name', {
            length: 100,
        }),

        lastName: varchar('last_name', {
            length: 100,
        }),

        profilePicture: varchar('profile_picture', {
            length: 1024,
        }),

        language: varchar('language', {
            length: 10,
        }).default('eng'),

        countryCode: varchar('country_code', { length: 4 }),
        phoneNumber: varchar('phone_number', { length: 20 }),
        phoneE164: varchar('phone_e164', { length: 20 }),

        email: varchar('email', {
            length: 255,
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
        uniqueIndex('users_email_idx').on(table.email),
        uniqueIndex('users_phone_e164_idx').on(table.phoneE164),
    ],
);
