import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { bookings, disputes, payoutItems, vehicles } from '@/database/schema';
import type { Booking } from '@/database/types';

/*
 * Payout persistence. Eligibility is completed, a non-null completed_at, the
 * snapshotted dispute window having elapsed, and no open dispute. An existing
 * payout item is excluded. vehicle_accepted_at is not part of this predicate.
 */
@Injectable()
export class PayoutsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Completed bookings whose own dispute window has elapsed and that are
     * not frozen by an open dispute or an existing payout item.
     * Do not add vehicle_accepted_at here. That timestamp releases a deposit
     * early and does not make the owner rental payable.
     */
    eligibleWhere(now: Date) {
        return and(
            eq(bookings.status, 'completed'),
            isNotNull(bookings.completedAt),
            sql`${bookings.completedAt} + (${bookings.disputeWindowDaysSnapshot} * interval '1 day') <= ${now}`,
            sql`not exists (
                select 1 from disputes
                where disputes.booking_id = ${bookings.id}
                  and disputes.status = 'open'
            )`,
            sql`not exists (
                select 1 from payout_items
                where payout_items.booking_id = ${bookings.id}
            )`,
        );
    }

    async eligibleBookingIds(now: Date): Promise<string[]> {
        const rows = await this.db
            .select({ id: bookings.id })
            .from(bookings)
            .where(this.eligibleWhere(now));
        return rows.map((row) => row.id);
    }

    /*
     * Re-checks eligibility under the booking lock. A dispute opened after
     * the id was selected drops out here.
     */
    async lockEligible(
        id: string,
        now: Date,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await db
            .select()
            .from(bookings)
            .where(and(eq(bookings.id, id), this.eligibleWhere(now)))
            .for('update');
        return row;
    }

    async ownerId(
        vehicleId: string,
        db: DrizzleDbOrTx,
    ): Promise<string | undefined> {
        const [row] = await db
            .select({ ownerId: vehicles.ownerId })
            .from(vehicles)
            .where(eq(vehicles.id, vehicleId));
        return row?.ownerId;
    }

    /*
     * Resolved payout adjustment. Null when there is no dispute or the admin
     * left the column null. Open disputes cannot reach this read because
     * eligibleWhere excludes them.
     */
    async payoutAdjustment(
        bookingId: string,
        db: DrizzleDbOrTx,
    ): Promise<string | null> {
        const [row] = await db
            .select({ amount: disputes.payoutAdjustmentAmount })
            .from(disputes)
            .where(
                and(
                    eq(disputes.bookingId, bookingId),
                    eq(disputes.status, 'resolved'),
                ),
            );
        return row?.amount ?? null;
    }

    /*
     * Writes eligible_at from the booking snapshot expression so the stored
     * instant matches the eligibility predicate. period_start is completed_at.
     * period_end is that same window end.
     */
    async insertPayout(
        bookingId: string,
        ownerId: string,
        amount: string,
        db: DrizzleDbOrTx,
    ): Promise<string | undefined> {
        const inserted = await db.execute<{ id: string }>(sql`
            INSERT INTO payouts (
                owner_id,
                period_start,
                period_end,
                eligible_at,
                amount,
                status
            )
            SELECT
                ${ownerId}::uuid,
                b.completed_at,
                b.completed_at + (b.dispute_window_days_snapshot * interval '1 day'),
                b.completed_at + (b.dispute_window_days_snapshot * interval '1 day'),
                ${amount}::numeric,
                'pending'::payout_status
            FROM bookings b
            WHERE b.id = ${bookingId}::uuid
            RETURNING id
        `);
        return inserted.rows[0]?.id;
    }

    async insertItem(
        payoutId: string,
        bookingId: string,
        amount: string,
        db: DrizzleDbOrTx,
    ): Promise<void> {
        await db.insert(payoutItems).values({
            payoutId,
            bookingId,
            amount,
        });
    }
}
