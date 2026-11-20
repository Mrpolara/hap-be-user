/*
 * One Razorpay charge for a booking. amount is the server total in rupees,
 * never a client-supplied number. provider_order_id is the Razorpay order.
 * provider_payment_id is set only when that order is captured for the same amount.
 */
import { sql } from 'drizzle-orm';
import {
    char,
    check,
    index,
    numeric,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { paymentStatusEnum } from './enums';
import { bookings } from './bookings';

export const payments = pgTable(
    'payments',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        bookingId: uuid('booking_id')
            .notNull()
            .references(() => bookings.id, {
                onDelete: 'restrict',
            }),

        currency: char('currency', { length: 3 }).default('INR').notNull(),
        idempotencyKey: varchar('idempotency_key', { length: 255 }).notNull(),
        failureCode: varchar('failure_code', { length: 100 }),
        provider: varchar('provider', {
            length: 50,
        }).notNull(),

        providerPaymentId: varchar('provider_payment_id', {
            length: 255,
        }),
        providerOrderId: varchar('provider_order_id', { length: 255 }),

        amount: numeric('amount', {
            precision: 12,
            scale: 2,
        }).notNull(),

        status: paymentStatusEnum('status').default('pending').notNull(),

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
        index('payments_booking_id_idx').on(table.bookingId),
        uniqueIndex('payments_idempotency_key_idx').on(table.idempotencyKey),

        uniqueIndex('payments_provider_payment_id_idx').on(
            table.provider,
            table.providerPaymentId,
        ),
        uniqueIndex('payments_provider_order_id_idx').on(
            table.provider,
            table.providerOrderId,
        ),
        /*
         * One live charge per booking. A failed row can be replaced.
         * succeeded and refunded stay unique so capture cannot be repeated
         * as a second payment.
         */
        uniqueIndex('payments_one_collectible_per_booking_idx')
            .on(table.bookingId)
            .where(
                sql`${table.status} in ('pending', 'processing', 'succeeded', 'refunded')`,
            ),
        check('payments_currency_inr_check', sql`${table.currency} = 'INR'`),
        check('payments_amount_positive_check', sql`${table.amount} > 0`),
    ],
);
