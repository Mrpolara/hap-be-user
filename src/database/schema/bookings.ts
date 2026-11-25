/*
 * Booking row. Money, tax, cancellation fee, and dispute window are snapshots.
 * Historical bookings keep the snapshot even if platform_settings change later.
 * commission_bps_snapshot is reserved and is not deducted in v1.
 */
import {
    check,
    char,
    index,
    integer,
    numeric,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users';
import { sql } from 'drizzle-orm';
import { bookingStatusEnum, depositStatusEnum } from './enums';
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

        /*
         * Unused by availability and by the expiry job. A row holds inventory
         * only while its status is in the exclusion constraint. Do not consult
         * this timestamp to free a vehicle.
         */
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
        dailyRateSnapshot: numeric('daily_rate_snapshot', {
            precision: 12,
            scale: 2,
        }),
        cancellationFeeBps: integer('cancellation_fee_bps')
            .notNull()
            .default(0),
        /*
         * FUTURE(HAP-commission): reserved. Do not deduct this from owner payouts in v1.
         * When product sets commission_bps, snapshot it here at payment capture time.
         * Do not invent a rate.
         */
        commissionBpsSnapshot: integer('commission_bps_snapshot'),
        disputeWindowDaysSnapshot: integer('dispute_window_days_snapshot')
            .notNull()
            .default(7),
        paymentDeadlineAt: timestamp('payment_deadline_at', {
            withTimezone: true,
        }),
        cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
        cancelledBy: uuid('cancelled_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        cancellationReason: varchar('cancellation_reason', {
            length: 500,
        }),
        /*
         * Set when the customer checks in. The no-show job requires this to
         * stay null. It is not an inventory signal; status is.
         */
        pickedUpAt: timestamp('picked_up_at', { withTimezone: true }),
        completedAt: timestamp('completed_at', { withTimezone: true }),
        /*
         * Set when the owner accepts the returned vehicle. Deposit release
         * can use this or the snapshotted dispute window. It is not a payout.
         */
        vehicleAcceptedAt: timestamp('vehicle_accepted_at', {
            withTimezone: true,
        }),
        depositStatus: depositStatusEnum('deposit_status')
            .notNull()
            .default('uncollected'),

        status: bookingStatusEnum('status')
            .default('pending_owner_approval')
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
            sql`${table.endTime} >= ${table.startTime} + interval '24 hours'`,
        ),
        check(
            'bookings_cancellation_fee_bps_check',
            sql`${table.cancellationFeeBps} BETWEEN 0 AND 10000`,
        ),
        check(
            'bookings_commission_bps_snapshot_check',
            sql`${table.commissionBpsSnapshot} IS NULL OR ${table.commissionBpsSnapshot} BETWEEN 0 AND 10000`,
        ),
        check(
            'bookings_dispute_window_check',
            sql`${table.disputeWindowDaysSnapshot} >= 0`,
        ),
        check('bookings_currency_inr_check', sql`${table.currency} = 'INR'`),
        /*
         * The charged total is the sum of the ledger lines. extras_amount is
         * part of the identity and is 0 in v1. Payment capture uses total_amount
         * and does not add these columns again.
         */
        check(
            'bookings_total_amount_check',
            sql`${table.totalAmount} = ${table.rentalAmount} + ${table.extrasAmount} + ${table.taxAmount} + ${table.depositAmount}`,
        ),
        // Exclusion constraint bookings_no_overlap is appended in the baseline
        // SQL. drizzle-orm 0.45 has no exclusion-constraint builder.
    ],
);
