/*
 * Refund lines for one captured payment. rental_tax and deposit are separate
 * rows so a cancellation fee cannot reduce the deposit. One row per booking
 * and kind. provider_refund_id is unique once Razorpay accepts the refund.
 */
import { sql } from 'drizzle-orm';
import {
    char,
    check,
    numeric,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { bookings } from './bookings';
import { refundKindEnum, refundStatusEnum } from './enums';
import { payments } from './payments';

export const refunds = pgTable(
    'refunds',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        bookingId: uuid('booking_id')
            .notNull()
            .references(() => bookings.id, { onDelete: 'restrict' }),
        paymentId: uuid('payment_id')
            .notNull()
            .references(() => payments.id, { onDelete: 'restrict' }),
        kind: refundKindEnum('kind').notNull(),
        amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
        currency: char('currency', { length: 3 }).default('INR').notNull(),
        status: refundStatusEnum('status').default('pending').notNull(),
        provider: varchar('provider', { length: 50 }).notNull(),
        providerRefundId: varchar('provider_refund_id', { length: 255 }),
        idempotencyKey: varchar('idempotency_key', { length: 255 }).notNull(),
        failureCode: varchar('failure_code', { length: 100 }),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        uniqueIndex('refunds_booking_kind_idx').on(table.bookingId, table.kind),
        uniqueIndex('refunds_idempotency_key_idx').on(table.idempotencyKey),
        uniqueIndex('refunds_provider_refund_id_idx').on(
            table.provider,
            table.providerRefundId,
        ),
        check('refunds_amount_check', sql`${table.amount} >= 0`),
        check('refunds_currency_inr_check', sql`${table.currency} = 'INR'`),
    ],
);
