// src/database/schema/payments.ts

import {
    char,
    index,
    numeric,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { paymentStatusEnum } from './enums';
import { bookings } from './bookings';
import { uniqueIndex } from 'drizzle-orm/pg-core';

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
    ],
);
