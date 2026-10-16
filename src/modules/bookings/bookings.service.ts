import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { createHash } from 'node:crypto';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import {
    bookingIdempotency,
    bookings,
    cities,
    taxRules,
    userDocuments,
    vehicles,
} from '@/database/schema';
import { CreateBookingRequestDto } from './dto/create-booking.request.dto';

const toPaise = (value: string) => {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
};
const fromPaise = (value: bigint) =>
    `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`;

@Injectable()
export class BookingsService {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async list(customerId: string) {
        return this.db
            .select()
            .from(bookings)
            .where(eq(bookings.customerId, customerId))
            .orderBy(desc(bookings.createdAt));
    }

    async findOne(customerId: string, id: string) {
        const [booking] = await this.db
            .select()
            .from(bookings)
            .where(
                and(eq(bookings.id, id), eq(bookings.customerId, customerId)),
            );
        if (!booking) throw new NotFoundException('Booking not found');
        return booking;
    }

    async create(
        customerId: string,
        key: string | undefined,
        body: CreateBookingRequestDto,
    ) {
        if (!key || key.length > 255)
            throw new BadRequestException('Idempotency-Key header is required');
        const start = new Date(body.startAt);
        const end = new Date(body.endAt);
        if (end <= start)
            throw new BadRequestException('endAt must be after startAt');
        const requestHash = createHash('sha256')
            .update(JSON.stringify(body))
            .digest('hex');
        try {
            return await this.db.transaction(async (tx) => {
                const [existing] = await tx
                    .select()
                    .from(bookingIdempotency)
                    .where(
                        and(
                            eq(bookingIdempotency.customerId, customerId),
                            eq(bookingIdempotency.key, key),
                        ),
                    );
                if (existing) {
                    if (existing.requestHash !== requestHash)
                        throw new BadRequestException(
                            'Idempotency-Key was used with a different request',
                        );
                    if (!existing.bookingId)
                        throw new BadRequestException(
                            'Booking request is in progress',
                        );
                    return this.findOne(customerId, existing.bookingId);
                }
                await tx
                    .insert(bookingIdempotency)
                    .values({ customerId, key, requestHash });
                const [vehicle] = await tx
                    .select({ vehicle: vehicles, city: cities })
                    .from(vehicles)
                    .innerJoin(cities, eq(cities.id, vehicles.cityId))
                    .where(eq(vehicles.id, body.vehicleId))
                    .for('update');
                if (
                    !vehicle ||
                    vehicle.vehicle.status !== 'active' ||
                    vehicle.vehicle.ownerId === customerId
                )
                    throw new NotFoundException('Vehicle not found');
                const [license] = await tx
                    .select()
                    .from(userDocuments)
                    .where(
                        and(
                            eq(userDocuments.userId, customerId),
                            eq(userDocuments.documentType, 'driving_license'),
                            eq(userDocuments.status, 'verified'),
                        ),
                    );
                if (!license || (license.expiresAt && license.expiresAt < end))
                    throw new BadRequestException(
                        'A verified driving license is required',
                    );
                const [taxRule] = await tx
                    .select()
                    .from(taxRules)
                    .where(
                        and(
                            eq(
                                taxRules.countryCode,
                                vehicle.city.country.slice(0, 2).toUpperCase(),
                            ),
                            lte(taxRules.effectiveFrom, new Date()),
                            or(
                                isNull(taxRules.effectiveTo),
                                gt(taxRules.effectiveTo, new Date()),
                            ),
                        ),
                    );
                if (!taxRule)
                    throw new BadRequestException(
                        'No active tax rule is configured for this booking',
                    );
                const hours = Math.ceil(
                    (end.getTime() - start.getTime()) / 3_600_000,
                );
                if (hours < 2)
                    throw new BadRequestException(
                        'Bookings require at least two hours',
                    );
                const daily = toPaise(vehicle.vehicle.dailyRate);
                const hourly = vehicle.vehicle.hourlyRate
                    ? toPaise(vehicle.vehicle.hourlyRate)
                    : null;
                const days = Math.floor(hours / 24);
                const remainder = hours % 24;
                const remainderPrice =
                    remainder === 0
                        ? 0n
                        : remainder >= 8
                          ? hourly
                              ? hourly * BigInt(remainder) < daily
                                  ? hourly * BigInt(remainder)
                                  : daily
                              : daily
                          : hourly
                            ? hourly * BigInt(remainder)
                            : daily;
                const rental = daily * BigInt(days) + remainderPrice;
                const rate = taxRule.rate
                    .replace('.', '')
                    .padEnd(4, '0')
                    .slice(0, 4);
                const tax = (rental * BigInt(rate) + 5_000n) / 10_000n;
                const deposit = toPaise(vehicle.vehicle.securityDeposit);
                const [booking] = await tx
                    .insert(bookings)
                    .values({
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
                        hourlyRateSnapshot: vehicle.vehicle.hourlyRate,
                        holdExpiresAt: new Date(Date.now() + 15 * 60_000),
                        status: vehicle.vehicle.instantBook
                            ? 'pending_payment'
                            : 'pending_owner_approval',
                    })
                    .returning();
                await tx
                    .update(bookingIdempotency)
                    .set({ bookingId: booking.id })
                    .where(
                        and(
                            eq(bookingIdempotency.customerId, customerId),
                            eq(bookingIdempotency.key, key),
                        ),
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
                throw new ConflictException(
                    'Vehicle is unavailable for these dates',
                );
            }
            throw error;
        }
    }
}
