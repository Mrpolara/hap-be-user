import {
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { bookings } from './bookings';

export const bookingIdempotency = pgTable(
    'booking_idempotency',
    {
        customerId: uuid('customer_id')
            .notNull()
            .references(() => users.id, { onDelete: 'restrict' }),
        key: varchar('key', { length: 255 }).notNull(),
        requestHash: varchar('request_hash', { length: 64 }).notNull(),
        bookingId: uuid('booking_id').references(() => bookings.id, {
            onDelete: 'restrict',
        }),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        uniqueIndex('booking_idempotency_customer_id_key_idx').on(
            table.customerId,
            table.key,
        ),
    ],
);
