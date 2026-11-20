/*
 * Minimum dispute hook for deposit release. An open row blocks the release
 * job. Phase 5 does not expose an admin API to insert or resolve these rows.
 * Phase 6 owns that UI. The table exists so the job's "no open dispute"
 * check is a real query rather than an assumption that disputes cannot exist.
 */
import { sql } from 'drizzle-orm';
import {
    check,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
} from 'drizzle-orm/pg-core';

import { bookings } from './bookings';
import { disputeStatusEnum } from './enums';

export const disputes = pgTable(
    'disputes',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        bookingId: uuid('booking_id')
            .notNull()
            .references(() => bookings.id, { onDelete: 'restrict' }),
        status: disputeStatusEnum('status').default('open').notNull(),
        openedAt: timestamp('opened_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    },
    (table) => [
        uniqueIndex('disputes_booking_id_idx').on(table.bookingId),
        check(
            'disputes_resolved_at_check',
            sql`(${table.status} = 'open' AND ${table.resolvedAt} IS NULL) OR (${table.status} = 'resolved' AND ${table.resolvedAt} IS NOT NULL)`,
        ),
    ],
);
