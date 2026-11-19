import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';

import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import { CreateBookingRequestDto } from './dto/create-booking.request.dto';
import { BookingsRepository } from './bookings.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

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
 * Booking requests before payment.
 * Create holds inventory inside one transaction: idempotency row, vehicle lock,
 * then the booking insert. Overlap is rejected by the database exclusion constraint.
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
    list(customerId: string) {
        return this.bookings.list(customerId);
    }

    /*
     * Returns one booking when it belongs to the customer. Other ids are not found.
     */
    async findOne(customerId: string, id: string) {
        const booking = await this.bookings.findForCustomer(customerId, id);
        if (!booking) throw new NotFoundError('Booking not found');
        return booking;
    }

    /*
     * Creates a pending_owner_approval booking.
     * The idempotency key, vehicle row lock, and insert commit together.
     * A repeated key with the same body returns the original booking.
     * Minimum duration is 24 hours. The customer cannot book their own vehicle.
     */
    async create(
        customerId: string,
        key: string | undefined,
        body: CreateBookingRequestDto,
    ) {
        if (!key || key.length > 255)
            throw new ValidationError('Idempotency-Key header is required');
        const start = new Date(body.startAt);
        const end = new Date(body.endAt);
        if (end <= start)
            throw new ValidationError('endAt must be after startAt');
        if (end.getTime() - start.getTime() < DAY_MS)
            throw new ValidationError('Bookings require at least 24 hours');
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
                if (existing) {
                    if (existing.requestHash !== requestHash)
                        throw new ValidationError(
                            'Idempotency-Key was used with a different request',
                        );
                    if (!existing.bookingId)
                        throw new ValidationError(
                            'Booking request is in progress',
                        );
                    return this.findOne(customerId, existing.bookingId);
                }
                await this.bookings.insertIdempotency(
                    customerId,
                    key,
                    requestHash,
                    tx,
                );
                const vehicle = await this.bookings.lockVehicle(
                    body.vehicleId,
                    tx,
                );
                if (
                    !vehicle ||
                    vehicle.vehicle.status !== 'active' ||
                    vehicle.vehicle.ownerId === customerId
                )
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
                    vehicle.city.countryCode,
                    tx,
                );
                if (!taxRule)
                    throw new ValidationError(
                        'No active tax rule is configured for this booking',
                    );
                const settings = await this.bookings.readPlatformSettings(tx);
                const days = Math.ceil(
                    (end.getTime() - start.getTime()) / DAY_MS,
                );
                const daily = toPaise(vehicle.vehicle.dailyRate);
                const rental = daily * BigInt(days);
                const tax =
                    (rental * taxFractionToBps(taxRule.rate) + 5_000n) /
                    10_000n;
                const deposit = toPaise(vehicle.vehicle.securityDeposit);
                /*
                 * FUTURE(HAP-commission): When product sets commission_bps, deduct HAP share from
                 * owner payout here and treat Razorpay fees as absorbed in that commission.
                 * Do not invent a rate. Snapshot bps onto the booking at payment capture time.
                 */
                const booking = await this.bookings.insertBooking(
                    {
                        customerId,
                        vehicleId: vehicle.vehicle.id,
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
                        dailyRateSnapshot: vehicle.vehicle.dailyRate,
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
                return booking;
            });
        } catch (error: unknown) {
            if (
                typeof error === 'object' &&
                error &&
                'code' in error &&
                error.code === '23P01'
            ) {
                throw new ConflictError(
                    'Vehicle is unavailable for these dates',
                );
            }
            throw error;
        }
    }
}
