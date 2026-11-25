/*
 * Identity row. Phone and email stay here until a later erasure.
 * deleted_at removes ordinary access immediately: OTP verify is refused and
 * existing sessions stop matching. It does not erase KYC or the phone.
 * lawful_hold_reason, when set, blocks KYC erasure eligibility. Profile and
 * document reads must not write either column.
 */
import { sql } from 'drizzle-orm';
import { userStatusEnum } from './enums';
import {
    pgTable,
    check,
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
        }),

        phoneE164: varchar('phone_e164', { length: 20 }),

        phoneVerifiedAt: timestamp('phone_verified_at', { withTimezone: true }),
        emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
        status: userStatusEnum('status').default('active').notNull(),
        suspendedReason: varchar('suspended_reason', { length: 500 }),
        suspendedAt: timestamp('suspended_at', { withTimezone: true }),
        deletedAt: timestamp('deleted_at', { withTimezone: true }),
        lawfulHoldReason: varchar('lawful_hold_reason', { length: 500 }),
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
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        uniqueIndex('users_email_idx').on(sql`lower(${table.email})`),
        uniqueIndex('users_phone_e164_idx').on(table.phoneE164),
        check(
            'users_language_check',
            sql`${table.language} IS NULL OR ${table.language} IN ('en', 'hi', 'gu')`,
        ),
    ],
);
