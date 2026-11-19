import { sql } from 'drizzle-orm';
import { check, integer, pgTable, timestamp } from 'drizzle-orm/pg-core';

/*
 * Singleton platform configuration.
 * cancellation_fee_bps defaults to 0. dispute_window_days defaults to 7.
 * FUTURE(HAP-commission): `commission_bps` is reserved and unused. Do not deduct
 * it from owner payouts in v1. Snapshot a rate onto the booking only when
 * product sets one, at payment capture time.
 */
export const platformSettings = pgTable(
    'platform_settings',
    {
        id: integer('id').primaryKey().default(1),
        cancellationFeeBps: integer('cancellation_fee_bps')
            .notNull()
            .default(0),
        commissionBps: integer('commission_bps'),
        paymentDeadlineMinutes: integer('payment_deadline_minutes')
            .notNull()
            .default(30),
        disputeWindowDays: integer('dispute_window_days').notNull().default(7),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        check('platform_settings_singleton_check', sql`${table.id} = 1`),
        check(
            'platform_settings_cancellation_fee_bps_check',
            sql`${table.cancellationFeeBps} BETWEEN 0 AND 10000`,
        ),
        check(
            'platform_settings_commission_bps_check',
            sql`${table.commissionBps} IS NULL OR ${table.commissionBps} BETWEEN 0 AND 10000`,
        ),
        check(
            'platform_settings_payment_deadline_check',
            sql`${table.paymentDeadlineMinutes} > 0`,
        ),
        check(
            'platform_settings_dispute_window_check',
            sql`${table.disputeWindowDays} >= 0`,
        ),
    ],
);
