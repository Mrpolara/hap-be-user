// src/database/schema/payout-items.ts

import { index, numeric, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

import { bookings } from './bookings';
import { payouts } from './payouts';

export const payoutItems = pgTable(
    'payout_items',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        payoutId: uuid('payout_id')
            .notNull()
            .references(() => payouts.id, {
                onDelete: 'cascade',
            }),

        bookingId: uuid('booking_id')
            .notNull()
            .unique()
            .references(() => bookings.id, {
                onDelete: 'restrict',
            }),

        amount: numeric('amount', {
            precision: 12,
            scale: 2,
        }).notNull(),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        index('payout_items_payout_id_idx').on(table.payoutId),

        index('payout_items_booking_id_idx').on(table.bookingId),
    ],
);
