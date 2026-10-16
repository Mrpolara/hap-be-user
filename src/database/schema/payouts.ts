// src/database/schema/payouts.ts

import {
    index,
    numeric,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { payoutStatusEnum } from './enums';
import { ownerProfiles } from './owner-profiles';

export const payouts = pgTable(
    'payouts',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        ownerId: uuid('owner_id')
            .notNull()
            .references(() => ownerProfiles.userId, {
                onDelete: 'restrict',
            }),

        periodStart: timestamp('period_start', {
            withTimezone: true,
        }).notNull(),

        periodEnd: timestamp('period_end', {
            withTimezone: true,
        }).notNull(),

        amount: numeric('amount', {
            precision: 12,
            scale: 2,
        }).notNull(),

        providerPayoutId: varchar('provider_payout_id', {
            length: 255,
        }),

        status: payoutStatusEnum('status').default('pending').notNull(),

        paidAt: timestamp('paid_at', {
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
    },
    (table) => [
        index('payouts_owner_id_idx').on(table.ownerId),

        index('payouts_status_idx').on(table.status),
    ],
);
