// src/database/schema/bookings.ts

import {
    check,
    char,
    index,
    numeric,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users';
import { sql } from 'drizzle-orm';
import { bookingStatusEnum } from './enums';
import { vehicles } from './vehicles';

export const bookings = pgTable(
    'bookings',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        customerId: uuid('customer_id')
            .notNull()
            .references(() => users.id, {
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

        holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }),
        rentalAmount: numeric('rental_amount', {
            precision: 12,
            scale: 2,
        }).notNull(),
        extrasAmount: numeric('extras_amount', {
            precision: 12,
            scale: 2,
        }).notNull(),
        taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull(),
        depositAmount: numeric('deposit_amount', {
            precision: 12,
            scale: 2,
        }).notNull(),
        currency: char('currency', { length: 3 }).default('INR').notNull(),
        taxRateSnapshot: numeric('tax_rate_snapshot'),
        hourlyRateSnapshot: numeric('hourly_rate_snapshot', {
            precision: 12,
            scale: 2,
        }),
        dailyRateSnapshot: numeric('daily_rate_snapshot', {
            precision: 12,
            scale: 2,
        }),
        cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
        cancelledBy: uuid('cancelled_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        cancellationReason: varchar('cancellation_reason', {
            length: 500,
        }),

        status: bookingStatusEnum('status')
            .default('pending_payment')
            .notNull(),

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
        index('bookings_customer_id_idx').on(table.customerId),

        index('bookings_vehicle_id_idx').on(table.vehicleId),

        index('bookings_status_idx').on(table.status),

        index('bookings_vehicle_id_start_time_end_time_idx')
            .on(table.vehicleId, table.startTime, table.endTime)
            .where(
                sql`${table.status} IN ('pending_payment', 'pending_owner_approval', 'confirmed', 'active')`,
            ),
        check(
            'bookings_time_check',
            sql`${table.endTime} > ${table.startTime}`,
        ),
    ],
);
