import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';

import {
    ConflictError,
    DomainException,
    NotFoundError,
    PersistenceInvariantException,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { fromPaise, toPaise } from '@/common/money/paise';
import {
    postgresExclusionViolation,
    postgresUniqueViolation,
} from '@/common/persistence/postgres-error';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { Booking } from '@/database/types';

import { PaymentsService } from '@/modules/payments/payments.service';

import { toBookingView, type BookingView } from './booking.mapper';
import { BookingsRepository } from './bookings.repository';
import { CancelBookingRequestDto } from './dto/cancel-booking.request.dto';
import { CompleteBookingRequestDto } from './dto/complete-booking.request.dto';
import { CreateBookingRequestDto } from './dto/create-booking.request.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PAYMENT_DEADLINE_MINUTES = 30;

const UNPAID_STATUSES = [
    'pending_owner_approval',
    'pending_payment',
] as const satisfies ReadonlyArray<Booking['status']>;

/*
 * `rate` is a fraction in [0, 1]. 0.1800 is 1,800 basis points, which is 18%.
 * Paise math stays in integers. Half a paisa rounds away from zero via + 5_000
 * before dividing by 10_000 at the call site.
 */
const taxFractionToBps = (rate: string): bigint => {
    const [whole, fraction = ''] = rate.split('.');
    if (!/^\d+$/.test(whole) || (fraction !== '' && !/^\d+$/.test(fraction))) {
        throw new ValidationError(
            'No active tax rule is configured for this booking',
        );
    }
    return BigInt(whole) * 10_000n + BigInt((fraction + '0000').slice(0, 4));
};

/*
 * Owner-approval booking requests. Create charges nothing and leaves
 * pending_owner_approval. Capture lives in the payments module and starts
 * only after the owner approves. Inventory is the vehicle row lock plus the
 * exclusion constraint. hold_expires_at is not used.
 */
@Injectable()
export class BookingsService {
    constructor(
        private readonly database: DatabaseTransaction,
        private readonly bookings: BookingsRepository,
        private readonly payments: PaymentsService,
    ) {}

    /*
     * Lists bookings owned by the authenticated customer.
     */
    async list(customerId: string): Promise<BookingView[]> {
        const rows = await this.bookings.listForCustomer(customerId);
        return rows.map((row) =>
            toBookingView(row.booking, row.vehicle, row.amountCharged),
        );
    }

    /*
     * Lists booking requests on vehicles this owner owns.
     */
    async listForOwner(ownerId: string): Promise<BookingView[]> {
        const rows = await this.bookings.listForOwner(ownerId);
        return rows.map((row) =>
            toBookingView(row.booking, row.vehicle, row.amountCharged),
        );
    }

    /*
     * Returns one booking when it belongs to the customer. Other ids are not found.
     */
    async findOne(customerId: string, id: string): Promise<BookingView> {
        const booking = await this.bookings.findForCustomer(customerId, id);
        if (!booking) throw new NotFoundError('Booking not found');
        return toBookingView(
            booking.booking,
            booking.vehicle,
            booking.amountCharged,
        );
    }

    /*
     * Creates a pending_owner_approval booking and charges nothing.
     * The idempotency key, vehicle row lock, overlap check, and insert commit
     * together. A repeated key with the same body returns the original booking.
     * A different body for that key is rejected. Minimum duration is 24 hours.
     * The customer cannot book their own vehicle. A verified driving license
     * must cover the trip end. Overlap uses the same half-open window as discovery.
     */
    async create(
        customerId: string,
        key: string | undefined,
        body: CreateBookingRequestDto,
    ): Promise<BookingView> {
        if (!key)
            throw new ValidationError('Idempotency-Key header is required');
        if (key.length > 255)
            throw new ValidationError(
                'Idempotency-Key must be at most 255 characters',
            );
        const start = new Date(body.startAt);
        const end = new Date(body.endAt);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()))
            throw new ValidationError('startAt and endAt must be valid dates');
        if (end <= start)
            throw new ValidationError('endAt must be after startAt');
        if (end.getTime() - start.getTime() < DAY_MS)
            throw new ValidationError('Bookings require at least 24 hours');
        if (start.getTime() < Date.now())
            throw new ValidationError('startAt must not be in the past');
        const requestHash = createHash('sha256')
            .update(JSON.stringify(body))
            .digest('hex');
        try {
            return await this.database.transaction(async (tx) => {
                const existing = await this.bookings.findIdempotency(
                    customerId,
                    key,
                    tx,
                );
                if (existing)
                    return this.viewForIdempotency(
                        customerId,
                        existing,
                        requestHash,
                        tx,
                    );
                await this.bookings.insertIdempotency(
                    customerId,
                    key,
                    requestHash,
                    tx,
                );
                const locked = await this.bookings.lockVehicle(
                    body.vehicleId,
                    tx,
                );
                if (!this.bookable(locked, customerId))
                    throw new NotFoundError('Vehicle not found');
                const license = await this.bookings.findVerifiedLicense(
                    customerId,
                    tx,
                );
                if (!license || (license.expiresAt && license.expiresAt < end))
                    throw new ValidationError(
                        'A verified driving license is required',
                    );
                const taxRule = await this.bookings.findActiveTaxRule(
                    locked.countryCode,
                    tx,
                );
                if (!taxRule)
                    throw new ValidationError(
                        'No active tax rule is configured for this booking',
                    );
                const settings = await this.bookings.readPlatformSettings(tx);
                if (
                    await this.bookings.inventoryOverlap(
                        locked.vehicle.id,
                        start,
                        end,
                        tx,
                    )
                )
                    throw new ConflictError(
                        'Vehicle is unavailable for these dates',
                    );
                /*
                 * Daily pricing only. A partial day rounds up. The check above
                 * already rejected a trip shorter than 24 hours, which is one day.
                 */
                const days = Math.ceil(
                    (end.getTime() - start.getTime()) / DAY_MS,
                );
                const daily = toPaise(locked.vehicle.dailyRate);
                const rental = daily * BigInt(days);
                const tax =
                    (rental * taxFractionToBps(taxRule.rate) + 5_000n) /
                    10_000n;
                const deposit = toPaise(locked.vehicle.securityDeposit);
                /*
                 * FUTURE(HAP-commission): When product sets commission_bps, deduct HAP share from
                 * owner payout here and treat Razorpay fees as absorbed in that commission.
                 * Do not invent a rate. Snapshot bps onto the booking at payment capture time.
                 * Phase 4 stores the quote and inserts no payment row. amountCharged stays 0.
                 */
                const booking = await this.bookings.insertBooking(
                    {
                        customerId,
                        vehicleId: locked.vehicle.id,
                        startTime: start,
                        endTime: end,
                        pickupAddress: body.pickupAddress,
                        dropoffAddress: body.dropoffAddress,
                        rentalAmount: fromPaise(rental),
                        extrasAmount: '0.00',
                        taxAmount: fromPaise(tax),
                        depositAmount: fromPaise(deposit),
                        totalAmount: fromPaise(rental + tax + deposit),
                        taxRateSnapshot: taxRule.rate,
                        dailyRateSnapshot: locked.vehicle.dailyRate,
                        cancellationFeeBps: settings?.cancellationFeeBps ?? 0,
                        commissionBpsSnapshot: null,
                        disputeWindowDaysSnapshot:
                            settings?.disputeWindowDays ?? 7,
                        status: 'pending_owner_approval',
                    },
                    tx,
                );
                await this.bookings.bindIdempotency(
                    customerId,
                    key,
                    booking.id,
                    tx,
                );
                return toBookingView(booking, {
                    id: locked.vehicle.id,
                    brand: locked.vehicle.brand,
                    model: locked.vehicle.model,
                    vehicleType: locked.vehicle.vehicleType,
                    color: locked.vehicle.color,
                });
            });
        } catch (error: unknown) {
            if (error instanceof DomainException) throw error;
            if (postgresExclusionViolation(error))
                throw new ConflictError(
                    'Vehicle is unavailable for these dates',
                );
            /*
             * The losing concurrent insert hits 23505 after its transaction
             * aborts. Re-read the committed key. A missing row means the other
             * transaction has not committed yet, which the client can retry.
             */
            if (postgresUniqueViolation(error)?.includes('booking_idempotency'))
                return this.replayIdempotency(customerId, key, requestHash);
            throw error;
        }
    }

    /*
     * Owner approval. Only pending_owner_approval can move, and only the
     * vehicle owner can move it. The row lock serializes this with cancel.
     * The payment deadline is copied from platform_settings. No payment row
     * is written and no provider is called.
     */
    async approve(ownerId: string, bookingId: string): Promise<BookingView> {
        return this.database.transaction(async (tx) => {
            const locked = await this.requireOwnerBooking(
                ownerId,
                bookingId,
                tx,
            );
            if (locked.booking.status !== 'pending_owner_approval')
                throw new ConflictError('Booking can no longer be approved');
            const settings = await this.bookings.readPlatformSettings(tx);
            const minutes =
                settings?.paymentDeadlineMinutes ??
                DEFAULT_PAYMENT_DEADLINE_MINUTES;
            const updated = await this.bookings.replaceStatus(
                bookingId,
                ['pending_owner_approval'],
                {
                    status: 'pending_payment',
                    paymentDeadlineAt: new Date(Date.now() + minutes * 60_000),
                },
                tx,
            );
            if (!updated)
                throw new ConflictError('Booking can no longer be approved');
            return toBookingView(updated, locked.vehicle);
        });
    }

    /*
     * Owner rejection. Only pending_owner_approval can be rejected.
     * Nothing was charged, so there is nothing to refund.
     */
    async reject(ownerId: string, bookingId: string): Promise<BookingView> {
        return this.database.transaction(async (tx) => {
            const locked = await this.requireOwnerBooking(
                ownerId,
                bookingId,
                tx,
            );
            if (locked.booking.status !== 'pending_owner_approval')
                throw new ConflictError('Booking can no longer be rejected');
            const updated = await this.bookings.replaceStatus(
                bookingId,
                ['pending_owner_approval'],
                { status: 'rejected' },
                tx,
            );
            if (!updated)
                throw new ConflictError('Booking can no longer be rejected');
            return toBookingView(updated, locked.vehicle);
        });
    }

    /*
     * Customer cancel. Unpaid statuses are free and write no refund.
     * confirmed before start delegates to the payment service, which refunds
     * rental and tax from the snapshotted fee and the deposit on its own line.
     * active and later statuses cannot be cancelled. A cancelled paid booking
     * is replayed by the payment service without a second provider call.
     */
    async cancel(
        customerId: string,
        bookingId: string,
        body: CancelBookingRequestDto,
    ): Promise<BookingView> {
        const reason = body.reason?.trim() ? body.reason.trim() : null;
        const outcome = await this.database.transaction(async (tx) => {
            const locked = await this.bookings.lockById(bookingId, tx);
            if (!locked || locked.customerId !== customerId)
                throw new NotFoundError('Booking not found');
            if (
                UNPAID_STATUSES.includes(
                    locked.status as (typeof UNPAID_STATUSES)[number],
                )
            ) {
                const updated = await this.bookings.replaceStatus(
                    bookingId,
                    [...UNPAID_STATUSES],
                    {
                        status: 'cancelled',
                        cancelledAt: new Date(),
                        cancelledBy: customerId,
                        cancellationReason: reason,
                    },
                    tx,
                );
                if (!updated)
                    throw new ConflictError('Booking cannot be cancelled');
                const vehicle = await this.bookings.vehicleOwner(
                    updated.vehicleId,
                    tx,
                );
                if (!vehicle) throw new PersistenceInvariantException();
                return {
                    kind: 'unpaid' as const,
                    view: toBookingView(updated, vehicle),
                };
            }
            if (
                locked.status === 'cancelled' ||
                (locked.status === 'confirmed' &&
                    locked.pickedUpAt === null &&
                    locked.startTime.getTime() > Date.now())
            ) {
                return { kind: 'paid' as const };
            }
            throw new ConflictError('Booking cannot be cancelled');
        });
        if (outcome.kind === 'unpaid') return outcome.view;
        return this.payments.refundCancellation(customerId, bookingId, reason);
    }

    /*
     * Customer check-in. confirmed becomes active and picked_up_at is set.
     * The no-show job requires that timestamp to stay null. Check-in is
     * refused before the trip start and after the booking has left confirmed.
     */
    async checkIn(customerId: string, bookingId: string): Promise<BookingView> {
        return this.database.transaction(async (tx) => {
            const locked = await this.bookings.lockById(bookingId, tx);
            if (!locked || locked.customerId !== customerId)
                throw new NotFoundError('Booking not found');
            const now = new Date();
            if (
                locked.status !== 'confirmed' ||
                now.getTime() < locked.startTime.getTime() ||
                now.getTime() >= locked.endTime.getTime()
            ) {
                throw new ConflictError('Booking cannot be checked in');
            }
            const updated = await this.bookings.replaceStatus(
                bookingId,
                ['confirmed'],
                { status: 'active', pickedUpAt: now },
                tx,
            );
            if (!updated)
                throw new ConflictError('Booking cannot be checked in');
            const vehicle = await this.bookings.vehicleOwner(
                updated.vehicleId,
                tx,
            );
            if (!vehicle) throw new PersistenceInvariantException();
            const row = await this.bookings.findForCustomer(
                customerId,
                bookingId,
                tx,
            );
            if (!row) throw new PersistenceInvariantException();
            return toBookingView(updated, vehicle, row.amountCharged);
        });
    }

    /*
     * Owner completion. active becomes completed. vehicleOk records acceptance
     * of the returned vehicle, which lets deposit release run before the
     * dispute window ends. vehicleOk false leaves acceptance unset. This
     * does not refund and does not open a dispute.
     */
    async complete(
        ownerId: string,
        bookingId: string,
        body: CompleteBookingRequestDto,
    ): Promise<BookingView> {
        return this.database.transaction(async (tx) => {
            const locked = await this.requireOwnerBooking(
                ownerId,
                bookingId,
                tx,
            );
            if (locked.booking.status !== 'active') {
                throw new ConflictError('Booking cannot be completed');
            }
            const now = new Date();
            const updated = await this.bookings.replaceStatus(
                bookingId,
                ['active'],
                {
                    status: 'completed',
                    completedAt: now,
                    vehicleAcceptedAt: body.vehicleOk ? now : null,
                },
                tx,
            );
            if (!updated)
                throw new ConflictError('Booking cannot be completed');
            return toBookingView(updated, locked.vehicle);
        });
    }

    /*
     * Expires unpaid approvals past payment_deadline_at and owner requests
     * older than the live owner-response SLA. hold_expires_at is not read.
     */
    expireDue(now = new Date()): Promise<string[]> {
        return this.bookings.expireDue(now);
    }

    /*
     * Separate from unpaid expiry. Confirmed bookings past start with no
     * check-in become no_show. Rental is not refunded and the deposit stays
     * held for inspection.
     */
    transitionNoShows(now = new Date()): Promise<string[]> {
        return this.bookings.transitionNoShows(now);
    }

    private bookable(
        locked: Awaited<ReturnType<BookingsRepository['lockVehicle']>>,
        customerId: string,
    ): locked is NonNullable<typeof locked> {
        return Boolean(
            locked &&
            locked.vehicle.status === 'active' &&
            locked.vehicle.ownerId !== customerId &&
            locked.ownerStatus === 'active' &&
            locked.ownerDeletedAt === null &&
            locked.cityActive,
        );
    }

    private async requireOwnerBooking(
        ownerId: string,
        bookingId: string,
        tx: DrizzleDbOrTx,
    ) {
        const booking = await this.bookings.lockById(bookingId, tx);
        if (!booking) throw new NotFoundError('Booking not found');
        const vehicle = await this.bookings.vehicleOwner(booking.vehicleId, tx);
        if (!vehicle || vehicle.ownerId !== ownerId)
            throw new NotFoundError('Booking not found');
        return { booking, vehicle };
    }

    private async replayIdempotency(
        customerId: string,
        key: string,
        requestHash: string,
    ): Promise<BookingView> {
        const existing = await this.bookings.findIdempotency(customerId, key);
        if (!existing)
            throw new ValidationError('Booking request is in progress');
        return this.viewForIdempotency(customerId, existing, requestHash);
    }

    private async viewForIdempotency(
        customerId: string,
        existing: { requestHash: string; bookingId: string | null },
        requestHash: string,
        db?: DrizzleDbOrTx,
    ): Promise<BookingView> {
        if (existing.requestHash !== requestHash)
            throw new ValidationError(
                'Idempotency-Key was used with a different request',
            );
        if (!existing.bookingId)
            throw new ValidationError('Booking request is in progress');
        const row = await this.bookings.findForCustomer(
            customerId,
            existing.bookingId,
            db,
        );
        if (!row) throw new PersistenceInvariantException();
        return toBookingView(row.booking, row.vehicle, row.amountCharged);
    }
}
