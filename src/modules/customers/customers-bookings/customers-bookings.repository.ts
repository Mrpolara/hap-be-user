// src/modules/customers/customers-bookings/customers-bookings.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { bookings } from '@/database/schema';
import type { Booking } from '@/database/types';

/**
 * Provides database operations for customer bookings.
 *
 * This repository is responsible only for retrieving booking data
 * belonging to customer profiles.
 */
@Injectable()
export class CustomersBookingsRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Retrieves all bookings belonging to a customer.
     *
     * Results are ordered from newest to oldest based on creation time.
     *
     * @param customerId Customer profile ID.
     * @param db Database connection or transaction to use.
     * @returns All bookings belonging to the customer.
     */
    async findByCustomerId(
        customerId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Booking[]> {
        return db
            .select()
            .from(bookings)
            .where(eq(bookings.customerId, customerId))
            .orderBy(desc(bookings.createdAt));
    }
}
