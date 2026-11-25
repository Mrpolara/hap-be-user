import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    desc,
    eq,
    gt,
    inArray,
    isNotNull,
    isNull,
    lte,
    or,
    sql,
} from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { INVENTORY_HOLDING_STATUSES } from '@/database/inventory-hold';
import {
    bookingIdempotency,
    bookings,
    cities,
    platformSettings,
    taxRules,
    userDocuments,
    users,
    vehicleAvailabilityBlocks,
    vehicles,
} from '@/database/schema';
import type { Booking, NewBooking, Vehicle } from '@/database/types';

import type { BookingVehicleSummary } from './booking.mapper';

/*
 * Persistence for booking requests.
 * Inventory overlap uses the same half-open tstzrange as discovery and the
 * same holding statuses as bookings_no_overlap. The caller locks the vehicle
 * row before inventoryOverlap so a booking and a block cannot cross.
 */
export type LockedVehicle = {
    vehicle: Vehicle;
    countryCode: string;
    cityActive: boolean;
    ownerStatus: 'active' | 'suspended';
    ownerDeletedAt: Date | null;
};

export type BookingWithVehicle = {
    booking: Booking;
    vehicle: BookingVehicleSummary;
    amountCharged: string;
};

/*
 * Captured total for the booking view. paid_at is set only by capture and
 * is not cleared by a refund. Rows without a capture contribute 0.00.
 */
const amountCharged = sql<string>`coalesce((
    select amount::text from payments
    where booking_id = ${bookings.id}
      and paid_at is not null
    order by paid_at desc
    limit 1
), '0.00')`.as('amount_charged');

const vehicleSummary = {
    id: vehicles.id,
    brand: vehicles.brand,
    model: vehicles.model,
    vehicleType: vehicles.vehicleType,
    color: vehicles.color,
};

@Injectable()
export class BookingsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Customer list, newest first. The join is limited to the vehicle summary.
     */
    listForCustomer(customerId: string): Promise<BookingWithVehicle[]> {
        return this.db
            .select({
                booking: bookings,
                vehicle: vehicleSummary,
                amountCharged,
            })
            .from(bookings)
            .innerJoin(vehicles, eq(vehicles.id, bookings.vehicleId))
            .where(eq(bookings.customerId, customerId))
            .orderBy(desc(bookings.createdAt));
    }

    /*
     * Owner list. Rows are limited to vehicles this owner owns.
     * owner_id is a filter, not a selected column.
     */
    listForOwner(ownerId: string): Promise<BookingWithVehicle[]> {
        return this.db
            .select({
                booking: bookings,
                vehicle: vehicleSummary,
                amountCharged,
            })
            .from(bookings)
            .innerJoin(vehicles, eq(vehicles.id, bookings.vehicleId))
            .where(eq(vehicles.ownerId, ownerId))
            .orderBy(desc(bookings.createdAt));
    }

    /*
     * One booking owned by the customer, with the vehicle summary.
     */
    async findForCustomer(
        customerId: string,
        id: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<BookingWithVehicle | undefined> {
        const [row] = await db
            .select({
                booking: bookings,
                vehicle: vehicleSummary,
                amountCharged,
            })
            .from(bookings)
            .innerJoin(vehicles, eq(vehicles.id, bookings.vehicleId))
            .where(
                and(eq(bookings.id, id), eq(bookings.customerId, customerId)),
            );
        return row;
    }

    /*
     * Locks the booking row so approve, reject, and cancel cannot interleave.
     */
    async lockById(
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

    /*
     * Vehicle summary plus owner id for an authorization check.
     * The owner id is not part of the HTTP vehicle summary.
     */
    async vehicleOwner(vehicleId: string, db: DrizzleDbOrTx) {
        const [row] = await db
            .select({
                id: vehicles.id,
                ownerId: vehicles.ownerId,
                brand: vehicles.brand,
                model: vehicles.model,
                vehicleType: vehicles.vehicleType,
                color: vehicles.color,
            })
            .from(vehicles)
            .where(eq(vehicles.id, vehicleId));
        return row;
    }

    async findIdempotency(
        customerId: string,
        key: string,
        db: DrizzleDbOrTx = this.db,
    ) {
        const [existing] = await db
            .select()
            .from(bookingIdempotency)
            .where(
                and(
                    eq(bookingIdempotency.customerId, customerId),
                    eq(bookingIdempotency.key, key),
                ),
            );
        return existing;
    }

    insertIdempotency(
        customerId: string,
        key: string,
        requestHash: string,
        db: DrizzleDbOrTx,
    ) {
        return db
            .insert(bookingIdempotency)
            .values({ customerId, key, requestHash });
    }

    /*
     * Locks the vehicle row only. City and owner columns are read for the
     * bookable check and are not locked, so a profile update is not blocked
     * for the whole booking transaction.
     */
    async lockVehicle(
        vehicleId: string,
        db: DrizzleDbOrTx,
    ): Promise<LockedVehicle | undefined> {
        const [row] = await db
            .select({
                vehicle: vehicles,
                countryCode: cities.countryCode,
                cityActive: cities.isActive,
                ownerStatus: users.status,
                ownerDeletedAt: users.deletedAt,
            })
            .from(vehicles)
            .innerJoin(cities, eq(cities.id, vehicles.cityId))
            .innerJoin(users, eq(users.id, vehicles.ownerId))
            .where(eq(vehicles.id, vehicleId))
            .for('update', { of: vehicles });
        return row;
    }

    async findVerifiedLicense(customerId: string, db: DrizzleDbOrTx) {
        const [license] = await db
            .select()
            .from(userDocuments)
            .where(
                and(
                    eq(userDocuments.userId, customerId),
                    eq(userDocuments.documentType, 'driving_license'),
                    eq(userDocuments.status, 'verified'),
                ),
            );
        return license;
    }

    async findActiveTaxRule(countryCode: string, db: DrizzleDbOrTx) {
        const [taxRule] = await db
            .select()
            .from(taxRules)
            .where(
                and(
                    eq(taxRules.countryCode, countryCode),
                    lte(taxRules.effectiveFrom, new Date()),
                    or(
                        isNull(taxRules.effectiveTo),
                        gt(taxRules.effectiveTo, new Date()),
                    ),
                ),
            );
        return taxRule;
    }

    async readPlatformSettings(db: DrizzleDbOrTx) {
        const [settings] = await db
            .select()
            .from(platformSettings)
            .where(eq(platformSettings.id, 1));
        return settings;
    }

    /*
     * Half-open overlap with a holding booking or an availability block.
     * The caller must already hold the vehicle row lock in this transaction.
     * `[)` matches bookings_no_overlap and vehicle_availability_blocks_no_overlap.
     * A window that starts when another ends is free.
     */
    async inventoryOverlap(
        vehicleId: string,
        start: Date,
        end: Date,
        db: DrizzleDbOrTx,
    ): Promise<boolean> {
        const bookingWindow = sql`tstzrange(${bookings.startTime}, ${bookings.endTime}, '[)') && tstzrange(${start}::timestamptz, ${end}::timestamptz, '[)')`;
        const [bookingHit] = await db
            .select({ id: bookings.id })
            .from(bookings)
            .where(
                and(
                    eq(bookings.vehicleId, vehicleId),
                    inArray(bookings.status, [...INVENTORY_HOLDING_STATUSES]),
                    bookingWindow,
                ),
            )
            .limit(1);
        if (bookingHit) return true;
        const blockWindow = sql`tstzrange(${vehicleAvailabilityBlocks.startsAt}, ${vehicleAvailabilityBlocks.endsAt}, '[)') && tstzrange(${start}::timestamptz, ${end}::timestamptz, '[)')`;
        const [blockHit] = await db
            .select({ id: vehicleAvailabilityBlocks.id })
            .from(vehicleAvailabilityBlocks)
            .where(
                and(
                    eq(vehicleAvailabilityBlocks.vehicleId, vehicleId),
                    blockWindow,
                ),
            )
            .limit(1);
        return Boolean(blockHit);
    }

    async insertBooking(
        values: NewBooking,
        db: DrizzleDbOrTx,
    ): Promise<Booking> {
        const [booking] = await db.insert(bookings).values(values).returning();
        return booking;
    }

    bindIdempotency(
        customerId: string,
        key: string,
        bookingId: string,
        db: DrizzleDbOrTx,
    ) {
        return db
            .update(bookingIdempotency)
            .set({ bookingId })
            .where(
                and(
                    eq(bookingIdempotency.customerId, customerId),
                    eq(bookingIdempotency.key, key),
                ),
            );
    }

    /*
     * Status change allowed only from the listed statuses.
     * The row lock is the race control. This predicate is the backstop.
     */
    async replaceStatus(
        id: string,
        from: Array<Booking['status']>,
        patch: Partial<NewBooking>,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [booking] = await db
            .update(bookings)
            .set({ ...patch, updatedAt: new Date() })
            .where(and(eq(bookings.id, id), inArray(bookings.status, from)))
            .returning();
        return booking;
    }

    /*
     * Frees inventory for unpaid approvals and stale owner requests.
     * pending_payment expires from the deadline copied at approval.
     * pending_owner_approval expires when its age passes the live
     * owner_approval_deadline_minutes setting. hold_expires_at is not read.
     * One UPDATE is the transaction. Other statuses are untouched.
     */
    async expireDue(now: Date, db: DrizzleDbOrTx = this.db): Promise<string[]> {
        const rows = await db
            .update(bookings)
            .set({ status: 'expired', updatedAt: now })
            .where(
                or(
                    and(
                        eq(bookings.status, 'pending_payment'),
                        isNotNull(bookings.paymentDeadlineAt),
                        lte(bookings.paymentDeadlineAt, now),
                    ),
                    and(
                        eq(bookings.status, 'pending_owner_approval'),
                        sql`${bookings.createdAt} + (SELECT owner_approval_deadline_minutes FROM platform_settings WHERE id = 1) * interval '1 minute' <= ${now}`,
                    ),
                ),
            )
            .returning({ id: bookings.id });
        return rows.map((row) => row.id);
    }

    /*
     * Moves a confirmed booking to no_show when the start has passed and
     * nobody checked in. This does not refund rental or deposit and does
     * not expire unpaid approvals. hold_expires_at is not read.
     */
    async transitionNoShows(
        now: Date,
        db: DrizzleDbOrTx = this.db,
    ): Promise<string[]> {
        const rows = await db
            .update(bookings)
            .set({ status: 'no_show', updatedAt: now })
            .where(
                and(
                    eq(bookings.status, 'confirmed'),
                    isNull(bookings.pickedUpAt),
                    lte(bookings.startTime, now),
                ),
            )
            .returning({ id: bookings.id });
        return rows.map((row) => row.id);
    }
}
