import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import {
    bookings,
    disputes,
    payoutItems,
    userDocuments,
    vehicles,
} from '@/database/schema';
import type { Booking, Dispute } from '@/database/types';

/*
 * Dispute persistence. The booking row lock is taken before an open or a
 * resolve so a deposit release or a payout insert cannot commit against a
 * booking whose dispute state is changing in this transaction.
 */
@Injectable()
export class DisputesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Admin queue. One status at a time, newest open or resolved row first.
     */
    async listByStatus(status: Dispute['status']): Promise<Dispute[]> {
        return this.db
            .select()
            .from(disputes)
            .where(eq(disputes.status, status))
            .orderBy(desc(disputes.openedAt));
    }

    /*
     * Locks the booking. Deposit release and payout creation lock the same
     * row and then re-read the open-dispute predicate.
     */
    async lockBooking(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await db
            .select()
            .from(bookings)
            .where(eq(bookings.id, id))
            .for('update');
        return row;
    }

    async vehicleOwner(
        vehicleId: string,
        db: DrizzleDbOrTx,
    ): Promise<{ ownerId: string } | undefined> {
        const [row] = await db
            .select({ ownerId: vehicles.ownerId })
            .from(vehicles)
            .where(eq(vehicles.id, vehicleId));
        return row;
    }

    /*
     * Same window expression as payout eligibility, still open when the
     * snapshot end is strictly after now. vehicle_accepted_at is not read.
     */
    async disputeWindowOpen(
        id: string,
        now: Date,
        db: DrizzleDbOrTx,
    ): Promise<boolean> {
        const [row] = await db
            .select({ id: bookings.id })
            .from(bookings)
            .where(
                and(
                    eq(bookings.id, id),
                    eq(bookings.status, 'completed'),
                    isNotNull(bookings.completedAt),
                    sql`${bookings.completedAt} + (${bookings.disputeWindowDaysSnapshot} * interval '1 day') > ${now}`,
                ),
            );
        return Boolean(row);
    }

    async findByBooking(
        bookingId: string,
        db: DrizzleDbOrTx,
    ): Promise<Dispute | undefined> {
        const [row] = await db
            .select()
            .from(disputes)
            .where(eq(disputes.bookingId, bookingId));
        return row;
    }

    async findById(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<Dispute | undefined> {
        const [row] = await db
            .select()
            .from(disputes)
            .where(eq(disputes.id, id));
        return row;
    }

    /*
     * Locks the dispute row after the booking lock. A second resolve waits
     * and then sees the resolved status.
     */
    async lockById(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<Dispute | undefined> {
        const [row] = await db
            .select()
            .from(disputes)
            .where(eq(disputes.id, id))
            .for('update');
        return row;
    }

    async findPayoutItem(
        bookingId: string,
        db: DrizzleDbOrTx,
    ): Promise<{ id: string } | undefined> {
        const [row] = await db
            .select({ id: payoutItems.id })
            .from(payoutItems)
            .where(eq(payoutItems.bookingId, bookingId));
        return row;
    }

    /*
     * Counts evidence ids that belong to the owner. A mismatch means at
     * least one ref is missing or owned by someone else.
     */
    async countOwnedDocuments(
        ownerId: string,
        ids: string[],
        db: DrizzleDbOrTx,
    ): Promise<number> {
        if (ids.length === 0) return 0;
        const rows = await db
            .select({ id: userDocuments.id })
            .from(userDocuments)
            .where(
                and(
                    eq(userDocuments.userId, ownerId),
                    inArray(userDocuments.id, ids),
                ),
            );
        return rows.length;
    }

    async insertOpen(
        values: {
            bookingId: string;
            openedBy: string;
            reason: string;
            evidenceDocumentIds: string[];
        },
        db: DrizzleDbOrTx,
    ): Promise<Dispute> {
        const [row] = await db
            .insert(disputes)
            .values({
                bookingId: values.bookingId,
                status: 'open',
                openedBy: values.openedBy,
                reason: values.reason,
                evidenceDocumentIds: values.evidenceDocumentIds,
            })
            .returning();
        return row;
    }

    /*
     * Open becomes resolved. Impact columns stay null when the admin omits
     * them. The status check requires resolved_at and forbids impact on an
     * open row, so this update sets them together.
     */
    async markResolved(
        id: string,
        values: {
            resolvedBy: string;
            resolvedAt: Date;
            resolution: string;
            depositWithheldAmount: string | null;
            payoutAdjustmentAmount: string | null;
        },
        db: DrizzleDbOrTx,
    ): Promise<Dispute | undefined> {
        const [row] = await db
            .update(disputes)
            .set({
                status: 'resolved',
                resolvedBy: values.resolvedBy,
                resolvedAt: values.resolvedAt,
                resolution: values.resolution,
                depositWithheldAmount: values.depositWithheldAmount,
                payoutAdjustmentAmount: values.payoutAdjustmentAmount,
            })
            .where(and(eq(disputes.id, id), eq(disputes.status, 'open')))
            .returning();
        return row;
    }
}
