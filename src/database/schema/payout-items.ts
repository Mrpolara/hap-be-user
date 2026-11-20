/*
 * One booking belongs to at most one payout. The unique booking_id is the
 * backstop that stops a second payout job from paying the same rental twice.
 */
import { sql } from 'drizzle-orm';
import {
    check,
    index,
    numeric,
    pgTable,
    timestamp,
    uuid,
} from 'drizzle-orm/pg-core';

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
        check(
            'payout_items_amount_nonnegative_check',
            sql`${table.amount} >= 0`,
        ),
    ],
);
