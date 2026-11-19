import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';

import {
    ConflictError,
    DomainException,
    NotFoundError,
    PersistenceInvariantException,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    postgresExclusionViolation,
    postgresUniqueViolation,
} from '@/common/persistence/postgres-error';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { Booking } from '@/database/types';

import { toBookingView, type BookingView } from './booking.mapper';
import { BookingsRepository } from './bookings.repository';
import { CancelBookingRequestDto } from './dto/cancel-booking.request.dto';
import { CreateBookingRequestDto } from './dto/create-booking.request.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PAYMENT_DEADLINE_MINUTES = 30;

const UNPAID_STATUSES = [
    'pending_owner_approval',
    'pending_payment',
] as const satisfies ReadonlyArray<Booking['status']>;

const toPaise = (value: string) => {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
};
const fromPaise = (value: bigint) =>
    `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`;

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
 * pending_owner_approval. Payment capture is Phase 5 and starts only after
 * the owner approves. Inventory is the vehicle row lock plus the exclusion
 * constraint. hold_expires_at is not used.
 */
@Injectable()
export class BookingsService {
    constructor(
        private readonly database: DatabaseTransaction,
        private readonly bookings: BookingsRepository,
    ) {}

    /*
     * Lists bookings owned by the authenticated customer.
     */
    async list(customerId: string): Promise<BookingView[]> {
        const rows = await this.bookings.listForCustomer(customerId);
        return rows.map((row) => toBookingView(row.booking, row.vehicle));
    }

    /*
     * Lists booking requests on vehicles this owner owns.
     */
    async listForOwner(ownerId: string): Promise<BookingView[]> {
        const rows = await this.bookings.listForOwner(ownerId);
        return rows.map((row) => toBookingView(row.booking, row.vehicle));
    }

    /*
     * Returns one booking when it belongs to the customer. Other ids are not found.
     */
    async findOne(customerId: string, id: string): Promise<BookingView> {
        const booking = await this.bookings.findForCustomer(customerId, id);
        if (!booking) throw new NotFoundError('Booking not found');
        return toBookingView(booking.booking, booking.vehicle);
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
     * Customer cancel while unpaid. pending_owner_approval and pending_payment
     * are free. Confirmed and later statuses are not cancelled here.
     * The booking row lock makes this atomic with approve and reject.
     */
    async cancel(
        customerId: string,
        bookingId: string,
        body: CancelBookingRequestDto,
    ): Promise<BookingView> {
        const reason = body.reason?.trim() ? body.reason.trim() : null;
        return this.database.transaction(async (tx) => {
            const locked = await this.bookings.lockById(bookingId, tx);
            if (!locked || locked.customerId !== customerId)
                throw new NotFoundError('Booking not found');
            if (
                !UNPAID_STATUSES.includes(
                    locked.status as (typeof UNPAID_STATUSES)[number],
                )
            )
                throw new ConflictError('Booking cannot be cancelled');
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
            return toBookingView(updated, vehicle);
        });
    }

    /*
     * Expires unpaid approvals past payment_deadline_at and owner requests
     * older than the live owner-response SLA. hold_expires_at is not read.
     */
    expireDue(now = new Date()): Promise<string[]> {
        return this.bookings.expireDue(now);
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
        return toBookingView(row.booking, row.vehicle);
    }
}
