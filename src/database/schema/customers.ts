// src/database/schema/customers.ts

import {
    index,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
} from 'drizzle-orm/pg-core';

import { customerAccountStatusEnum, customerKycStatusEnum } from './enums';

import { users } from './users';

export const customers = pgTable(
    'customers',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, {
                onDelete: 'cascade',
            }),

        accountStatus: customerAccountStatusEnum('account_status')
            .default('pending')
            .notNull(),

        kycStatus: customerKycStatusEnum('kyc_status')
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
        uniqueIndex('customers_user_id_idx').on(table.userId),

        index('customers_status_idx').on(table.accountStatus),
    ],
);
