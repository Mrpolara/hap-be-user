/*
 * One review row per booking.
 * Discovery averages rating only when that booking is completed, the review
 * vehicle matches the booking vehicle, and the review customer matches the
 * booking customer. Creating or editing a review is Phase 7.
 */
import {
    check,
    index,
    integer,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { bookings } from './bookings';
import { users } from './users';
import { vehicles } from './vehicles';

export const vehicleReviews = pgTable(
    'vehicle_reviews',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        bookingId: uuid('booking_id')
            .notNull()
            .references(() => bookings.id, { onDelete: 'restrict' }),
        vehicleId: uuid('vehicle_id')
            .notNull()
            .references(() => vehicles.id, { onDelete: 'restrict' }),
        customerId: uuid('customer_id')
            .notNull()
            .references(() => users.id, { onDelete: 'restrict' }),
        rating: integer('rating').notNull(),
        comment: varchar('comment', { length: 1000 }),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        uniqueIndex('vehicle_reviews_booking_id_idx').on(table.bookingId),
        index('vehicle_reviews_vehicle_id_idx').on(table.vehicleId),
        check(
            'vehicle_reviews_rating_check',
            sql`${table.rating} BETWEEN 1 AND 5`,
        ),
    ],
);
