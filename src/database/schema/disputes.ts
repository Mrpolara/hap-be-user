/*
 * One dispute per booking. An open row blocks deposit release and payout
 * creation. Phase 5 still inserts only booking_id and status, and resolves by
 * setting status and resolved_at. Those rows leave the impact columns null,
 * which means no damage: the full deposit can be released and the owner
 * rental is not reduced. Opening and resolving through the API fills
 * opened_by, reason, evidence document ids, and the admin outcome.
 */
import { sql } from 'drizzle-orm';
import {
    check,
    numeric,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { bookings } from './bookings';
import { disputeStatusEnum } from './enums';
import { users } from './users';

export const disputes = pgTable(
    'disputes',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        bookingId: uuid('booking_id')
            .notNull()
            .references(() => bookings.id, { onDelete: 'restrict' }),
        status: disputeStatusEnum('status').default('open').notNull(),
        openedBy: uuid('opened_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        reason: varchar('reason', { length: 500 }),
        /*
         * user_documents ids the owner attaches (identity, licence, photos).
         * Empty is allowed. The ids are refs, not document numbers.
         */
        evidenceDocumentIds: uuid('evidence_document_ids')
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        resolution: varchar('resolution', { length: 2000 }),
        resolvedBy: uuid('resolved_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        /*
         * Null on resolve means no damage. A positive withhold is the part of
         * the deposit that is not refunded. It is not added to the owner payout.
         */
        depositWithheldAmount: numeric('deposit_withheld_amount', {
            precision: 12,
            scale: 2,
        }),
        /*
         * Null on resolve means the owner rental is unchanged. A positive
         * amount is subtracted from the rental snapshot at payout time.
         * Commission is not stored here.
         */
        payoutAdjustmentAmount: numeric('payout_adjustment_amount', {
            precision: 12,
            scale: 2,
        }),
        openedAt: timestamp('opened_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    },
    (table) => [
        uniqueIndex('disputes_booking_id_idx').on(table.bookingId),
        /*
         * Open rows have no resolution and no money impact. Resolved rows
         * have resolved_at. Null impact on a resolved row is no damage, so a
         * Phase 5 update that only sets status and resolved_at stays valid.
         */
        check(
            'disputes_status_check',
            sql`(
                ${table.status} = 'open'
                AND ${table.resolvedAt} IS NULL
                AND ${table.resolvedBy} IS NULL
                AND ${table.resolution} IS NULL
                AND ${table.depositWithheldAmount} IS NULL
                AND ${table.payoutAdjustmentAmount} IS NULL
            ) OR (
                ${table.status} = 'resolved'
                AND ${table.resolvedAt} IS NOT NULL
                AND (${table.depositWithheldAmount} IS NULL OR ${table.depositWithheldAmount} >= 0)
                AND (${table.payoutAdjustmentAmount} IS NULL OR ${table.payoutAdjustmentAmount} >= 0)
            )`,
        ),
    ],
);
