// src/database/schema/bookings.ts

import {
    index,
    numeric,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { customers } from './customers';
import { bookingStatusEnum } from './enums';
import { vehicles } from './vehicles';

export const bookings = pgTable(
    'bookings',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        customerId: uuid('customer_id')
            .notNull()
            .references(() => customers.id, {
                onDelete: 'restrict',
            }),

        vehicleId: uuid('vehicle_id')
            .notNull()
            .references(() => vehicles.id, {
                onDelete: 'restrict',
            }),

        startTime: timestamp('start_time', {
            withTimezone: true,
        }).notNull(),

        endTime: timestamp('end_time', {
            withTimezone: true,
        }).notNull(),

        pickupAddress: varchar('pickup_address', {
            length: 500,
        }),

        dropoffAddress: varchar('dropoff_address', {
            length: 500,
        }),

        pickupLatitude: numeric('pickup_latitude', {
            precision: 9,
            scale: 6,
        }),

        pickupLongitude: numeric('pickup_longitude', {
            precision: 9,
            scale: 6,
        }),

        dropoffLongitude: numeric('dropoff_longitude', {
            precision: 9,
            scale: 6,
        }),

        dropoffLatitude: numeric('dropoff_latitude', {
            precision: 9,
            scale: 6,
        }),

        totalAmount: numeric('total_amount', {
            precision: 12,
            scale: 2,
        }).notNull(),

        cancellationReason: varchar('cancellation_reason', {
            length: 500,
        }),

        status: bookingStatusEnum('status').default('pending').notNull(),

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
        index('bookings_customer_id_idx').on(table.customerId),

        index('bookings_vehicle_id_idx').on(table.vehicleId),

        index('bookings_status_idx').on(table.status),

        index('bookings_dates_idx').on(table.startTime, table.endTime),
    ],
);
