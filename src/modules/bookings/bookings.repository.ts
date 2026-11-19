import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, lte, or } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import {
    bookingIdempotency,
    bookings,
    cities,
    platformSettings,
    taxRules,
    userDocuments,
    vehicles,
} from '@/database/schema';

@Injectable()
export class BookingsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    list(customerId: string) {
        return this.db
            .select()
            .from(bookings)
            .where(eq(bookings.customerId, customerId))
            .orderBy(desc(bookings.createdAt));
    }

    async findForCustomer(customerId: string, id: string) {
        const [booking] = await this.db
            .select()
            .from(bookings)
            .where(
                and(eq(bookings.id, id), eq(bookings.customerId, customerId)),
            );
        return booking;
    }

    async findIdempotency(customerId: string, key: string, db: DrizzleDbOrTx) {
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

    async lockVehicle(vehicleId: string, db: DrizzleDbOrTx) {
        const [vehicle] = await db
            .select({ vehicle: vehicles, city: cities })
            .from(vehicles)
            .innerJoin(cities, eq(cities.id, vehicles.cityId))
            .where(eq(vehicles.id, vehicleId))
            .for('update');
        return vehicle;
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

    async insertBooking(
        values: typeof bookings.$inferInsert,
        db: DrizzleDbOrTx,
    ) {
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
}
