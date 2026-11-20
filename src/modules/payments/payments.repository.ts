import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    desc,
    eq,
    inArray,
    isNotNull,
    isNull,
    or,
    sql,
} from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import {
    bookings,
    disputes,
    payments,
    refunds,
    vehicles,
} from '@/database/schema';
import type { Booking, Payment } from '@/database/types';

import type { BookingVehicleSummary } from '@/modules/bookings/booking.mapper';

/*
 * Persistence for Razorpay charges, refund lines, and the deposit-release
 * predicate. Callers hold the booking row lock before a money write.
 * The open-dispute check is SQL so a missing dispute API cannot make the
 * predicate true by accident.
 */
const PROVIDER = 'razorpay';

const COLLECTIBLE = ['pending', 'processing', 'succeeded', 'refunded'] as const;

export type RefundKind = 'rental_tax' | 'deposit';

export type NewRefundLine = {
    bookingId: string;
    paymentId: string;
    kind: RefundKind;
    amount: string;
    idempotencyKey: string;
};

@Injectable()
export class PaymentsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Locks the booking row. Approve, cancel, capture, and check-in share
     * this lock so those writes cannot interleave.
     */
    async lockBooking(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [booking] = await db
            .select()
            .from(bookings)
            .where(eq(bookings.id, id))
            .for('update');
        return booking;
    }

    async findByIdempotency(key: string, db: DrizzleDbOrTx) {
        const [row] = await db
            .select()
            .from(payments)
            .where(eq(payments.idempotencyKey, key));
        return row;
    }

    /*
     * The single live charge for a booking, if one exists.
     * The partial unique index is the backstop for this read.
     */
    async findCollectible(bookingId: string, db: DrizzleDbOrTx) {
        const [row] = await db
            .select()
            .from(payments)
            .where(
                and(
                    eq(payments.bookingId, bookingId),
                    inArray(payments.status, [...COLLECTIBLE]),
                ),
            )
            .orderBy(desc(payments.createdAt))
            .limit(1);
        return row;
    }

    async insertPending(
        values: { bookingId: string; amount: string; idempotencyKey: string },
        db: DrizzleDbOrTx,
    ): Promise<Payment> {
        const [row] = await db
            .insert(payments)
            .values({
                bookingId: values.bookingId,
                amount: values.amount,
                currency: 'INR',
                idempotencyKey: values.idempotencyKey,
                provider: PROVIDER,
                status: 'pending',
            })
            .returning();
        return row;
    }

    /*
     * Claims a pending row that has no order yet. The status change is the
     * lock that keeps a second request from creating a second Razorpay order.
     */
    async claimForOrder(id: string): Promise<Payment | undefined> {
        const [row] = await this.db
            .update(payments)
            .set({ status: 'processing', updatedAt: new Date() })
            .where(
                and(
                    eq(payments.id, id),
                    eq(payments.status, 'pending'),
                    isNull(payments.providerOrderId),
                ),
            )
            .returning();
        return row;
    }

    /*
     * Returns a claimed row to pending when the provider call fails before
     * an order id is stored. A stored order id is left alone.
     */
    async releaseClaim(id: string): Promise<void> {
        await this.db
            .update(payments)
            .set({ status: 'pending', updatedAt: new Date() })
            .where(
                and(
                    eq(payments.id, id),
                    eq(payments.status, 'processing'),
                    isNull(payments.providerOrderId),
                ),
            );
    }

    async attachOrder(
        id: string,
        providerOrderId: string,
    ): Promise<Payment | undefined> {
        const [row] = await this.db
            .update(payments)
            .set({
                providerOrderId,
                status: 'pending',
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(payments.id, id),
                    eq(payments.status, 'processing'),
                    isNull(payments.providerOrderId),
                ),
            )
            .returning();
        return row;
    }

    async findByOrderId(orderId: string, db: DrizzleDbOrTx = this.db) {
        const [row] = await db
            .select()
            .from(payments)
            .where(
                and(
                    eq(payments.provider, PROVIDER),
                    eq(payments.providerOrderId, orderId),
                ),
            );
        return row;
    }

    /*
     * Records the captured provider payment id once. A second capture of a
     * different id does not match this predicate.
     */
    async markCaptured(
        id: string,
        providerPaymentId: string,
        paidAt: Date,
        db: DrizzleDbOrTx,
    ): Promise<Payment | undefined> {
        const [row] = await db
            .update(payments)
            .set({
                status: 'succeeded',
                providerPaymentId,
                paidAt,
                updatedAt: paidAt,
            })
            .where(
                and(
                    eq(payments.id, id),
                    inArray(payments.status, ['pending', 'processing']),
                    isNull(payments.providerPaymentId),
                ),
            )
            .returning();
        return row;
    }

    /*
     * pending_payment becomes confirmed and the deposit becomes held.
     * FUTURE(HAP-commission): When product sets commission_bps, deduct HAP share from
     * owner payout here and treat Razorpay fees as absorbed in that commission.
     * Do not invent a rate. Snapshot bps onto the booking at payment capture time.
     * This update does not read or write commission_bps_snapshot.
     */
    async confirmBooking(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await db
            .update(bookings)
            .set({
                status: 'confirmed',
                depositStatus: 'held',
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(bookings.id, id),
                    eq(bookings.status, 'pending_payment'),
                ),
            )
            .returning();
        return row;
    }

    async lockPaymentForRefund(
        bookingId: string,
        db: DrizzleDbOrTx,
    ): Promise<Payment | undefined> {
        const [row] = await db
            .select()
            .from(payments)
            .where(
                and(
                    eq(payments.bookingId, bookingId),
                    inArray(payments.status, ['succeeded', 'refunded']),
                ),
            )
            .for('update')
            .limit(1);
        return row;
    }

    async findRefund(bookingId: string, kind: RefundKind, db: DrizzleDbOrTx) {
        const [row] = await db
            .select()
            .from(refunds)
            .where(
                and(eq(refunds.bookingId, bookingId), eq(refunds.kind, kind)),
            );
        return row;
    }

    async insertRefund(values: NewRefundLine, db: DrizzleDbOrTx) {
        const [row] = await db
            .insert(refunds)
            .values({
                ...values,
                currency: 'INR',
                provider: PROVIDER,
                status: 'pending',
            })
            .returning();
        return row;
    }

    async markRefundSucceeded(
        id: string,
        providerRefundId: string,
        db: DrizzleDbOrTx,
    ) {
        const [row] = await db
            .update(refunds)
            .set({
                status: 'succeeded',
                providerRefundId,
                updatedAt: new Date(),
            })
            .where(and(eq(refunds.id, id), eq(refunds.status, 'pending')))
            .returning();
        return row;
    }

    async markPaymentRefunded(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<Payment | undefined> {
        const [row] = await db
            .update(payments)
            .set({ status: 'refunded', updatedAt: new Date() })
            .where(and(eq(payments.id, id), eq(payments.status, 'succeeded')))
            .returning();
        return row;
    }

    /*
     * Confirmed becomes cancelled and the deposit line is released with the
     * refund rows written in the same transaction.
     */
    async markBookingCancelled(
        id: string,
        customerId: string,
        reason: string | null,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const now = new Date();
        const [row] = await db
            .update(bookings)
            .set({
                status: 'cancelled',
                cancelledAt: now,
                cancelledBy: customerId,
                cancellationReason: reason,
                depositStatus: 'released',
                updatedAt: now,
            })
            .where(and(eq(bookings.id, id), eq(bookings.status, 'confirmed')))
            .returning();
        return row;
    }

    /*
     * Withheld amount on a resolved dispute. Null means there is no row or
     * the admin left the column null, which is no damage and a full refund.
     * Open disputes are excluded by depositReleaseWhere before this read.
     */
    async resolvedDepositWithheld(
        bookingId: string,
        db: DrizzleDbOrTx,
    ): Promise<string | null> {
        const [row] = await db
            .select({ amount: disputes.depositWithheldAmount })
            .from(disputes)
            .where(
                and(
                    eq(disputes.bookingId, bookingId),
                    eq(disputes.status, 'resolved'),
                ),
            );
        return row?.amount ?? null;
    }

    async markDepositReleased(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await db
            .update(bookings)
            .set({ depositStatus: 'released', updatedAt: new Date() })
            .where(
                and(
                    eq(bookings.id, id),
                    eq(bookings.status, 'completed'),
                    eq(bookings.depositStatus, 'held'),
                ),
            )
            .returning();
        return row;
    }

    /*
     * Completed bookings whose deposit is still held. Owner acceptance
     * qualifies immediately. Otherwise the snapshotted dispute window must
     * have elapsed. An open dispute blocks both paths. no_show is not
     * completed, so it cannot match.
     */
    depositReleaseWhere(now: Date) {
        return and(
            eq(bookings.depositStatus, 'held'),
            eq(bookings.status, 'completed'),
            sql`not exists (
                select 1 from disputes
                where disputes.booking_id = ${bookings.id}
                  and disputes.status = 'open'
            )`,
            or(
                isNotNull(bookings.vehicleAcceptedAt),
                sql`${bookings.completedAt} is not null and ${bookings.completedAt} + (${bookings.disputeWindowDaysSnapshot} * interval '1 day') <= ${now}`,
            ),
        );
    }

    async depositReleaseIds(now: Date): Promise<string[]> {
        const rows = await this.db
            .select({ id: bookings.id })
            .from(bookings)
            .where(this.depositReleaseWhere(now));
        return rows.map((row) => row.id);
    }

    async lockDepositRelease(
        id: string,
        now: Date,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await db
            .select()
            .from(bookings)
            .where(and(eq(bookings.id, id), this.depositReleaseWhere(now)))
            .for('update');
        return row;
    }

    async vehicleSummary(
        vehicleId: string,
        db: DrizzleDbOrTx,
    ): Promise<BookingVehicleSummary | undefined> {
        const [row] = await db
            .select({
                id: vehicles.id,
                brand: vehicles.brand,
                model: vehicles.model,
                vehicleType: vehicles.vehicleType,
                color: vehicles.color,
            })
            .from(vehicles)
            .where(eq(vehicles.id, vehicleId));
        return row;
    }

    /*
     * Captured rupees. paid_at stays set after a later refund, so the booking
     * view keeps the captured total rather than the net of refunds.
     */
    async capturedAmount(
        bookingId: string,
        db: DrizzleDbOrTx,
    ): Promise<string> {
        const [row] = await db
            .select({ amount: payments.amount })
            .from(payments)
            .where(
                and(
                    eq(payments.bookingId, bookingId),
                    isNotNull(payments.paidAt),
                ),
            )
            .orderBy(desc(payments.paidAt))
            .limit(1);
        return row?.amount ?? '0.00';
    }
}
