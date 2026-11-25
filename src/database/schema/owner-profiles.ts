// src/database/schema/ownerProfiles.ts

import {
    pgTable,
    customType,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { verificationStatusEnum } from './enums';

import { users } from './users';

const encryptedBytes = customType<{ data: Buffer; driverData: Buffer }>({
    dataType: () => 'bytea',
});

export const ownerProfiles = pgTable('owner_profiles', {
    userId: uuid('user_id')
        .primaryKey()
        .references(() => users.id, {
            onDelete: 'restrict',
        }),

    displayName: varchar('display_name', {
        length: 150,
    }).notNull(),

    verifiedBy: uuid('verified_by').references(() => users.id, {
        onDelete: 'restrict',
    }),
    panCiphertext: encryptedBytes('pan_ciphertext'),
    payoutAccountRef: varchar('payout_account_ref', { length: 255 }),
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
        .$onUpdate(() => new Date())
        .notNull(),
});
