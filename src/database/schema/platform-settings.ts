import { sql } from 'drizzle-orm';
import {
    boolean,
    check,
    integer,
    pgTable,
    timestamp,
} from 'drizzle-orm/pg-core';

import { vehicleDocumentTypeEnum } from './enums';

/*
 * Singleton platform configuration.
 * cancellation_fee_bps defaults to 0. dispute_window_days defaults to 7.
 * payment_deadline_minutes is copied onto the booking when the owner approves.
 * owner_approval_deadline_minutes is the owner-response SLA. Default 1440
 * (24 hours). The expiry job reads the live value and compares it with
 * bookings.created_at. It does not read hold_expires_at. Changing this SLA
 * changes which still-open requests the next job run expires. It does not
 * move payment_deadline_at values already copied onto approved bookings.
 * FUTURE(HAP-commission): `commission_bps` is reserved and unused. Do not deduct
 * it from owner payouts in v1. Snapshot a rate onto the booking only when
 * product sets one, at payment capture time.
 * kyc_retention_years is the calendar-year wait before soft-deleted KYC is
 * eligible for erasure. account_erasure_policy_confirmed stays false until a
 * human confirms that policy. The Phase 1 stub reads both and does not erase.
 * required_vehicle_document_types is the legal list for private vehicles.
 * required_commercial_vehicle_document_types is the legal list when
 * commercial_use is true. The default commercial list includes
 * commercial_permit. Services read these arrays and do not hardcode them.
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
        /*
         * Owner-response SLA in minutes. The expiry job applies this to
         * pending_owner_approval.created_at. Default is 24 hours.
         */
        ownerApprovalDeadlineMinutes: integer('owner_approval_deadline_minutes')
            .notNull()
            .default(1440),
        disputeWindowDays: integer('dispute_window_days').notNull().default(7),
        kycRetentionYears: integer('kyc_retention_years').notNull().default(1),
        accountErasurePolicyConfirmed: boolean(
            'account_erasure_policy_confirmed',
        )
            .notNull()
            .default(false),
        requiredVehicleDocumentTypes: vehicleDocumentTypeEnum(
            'required_vehicle_document_types',
        )
            .array()
            .notNull()
            .default(
                sql`ARRAY['rc','insurance','puc']::vehicle_document_type[]`,
            ),
        requiredCommercialVehicleDocumentTypes: vehicleDocumentTypeEnum(
            'required_commercial_vehicle_document_types',
        )
            .array()
            .notNull()
            .default(
                sql`ARRAY['rc','insurance','puc','commercial_permit']::vehicle_document_type[]`,
            ),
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
            'platform_settings_owner_approval_deadline_check',
            sql`${table.ownerApprovalDeadlineMinutes} > 0`,
        ),
        check(
            'platform_settings_dispute_window_check',
            sql`${table.disputeWindowDays} >= 0`,
        ),
        check(
            'platform_settings_kyc_retention_years_check',
            sql`${table.kycRetentionYears} BETWEEN 0 AND 100`,
        ),
        check(
            'platform_settings_private_doc_types_check',
            sql`cardinality(${table.requiredVehicleDocumentTypes}) >= 1`,
        ),
        check(
            'platform_settings_commercial_doc_types_check',
            sql`cardinality(${table.requiredCommercialVehicleDocumentTypes}) >= 1`,
        ),
    ],
);
