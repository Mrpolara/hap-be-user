// src/database/schema/payments.ts

import {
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
            .notNull(),
    },
    (table) => [
        index('payments_booking_id_idx').on(table.bookingId),

        uniqueIndex('payments_provider_payment_id_idx').on(
            table.providerPaymentId,
        ),
    ],
);
