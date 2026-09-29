// src/modules/customers/customers.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { customers } from '@/database/schema';
import type { Customer, NewCustomer } from '@/database/types';

/**
 * Provides database operations for customer profiles.
 *
 * This repository is responsible only for customer persistence
 * and database queries.
 */
@Injectable()
export class CustomersRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Finds a customer by customer profile ID.
     *
     * @param customerId Customer profile ID.
     * @param db Database connection or transaction to use.
     * @returns The customer profile when found, otherwise undefined.
     */
    async findById(
        customerId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer | undefined> {
        return db.query.customers.findFirst({
            where: eq(customers.id, customerId),
        });
    }

    /**
     * Finds a customer by the associated user ID.
     *
     * @param userId User ID associated with the customer profile.
     * @param db Database connection or transaction to use.
     * @returns The customer profile when found, otherwise undefined.
     */
    async findByUserId(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer | undefined> {
        return db.query.customers.findFirst({
            where: eq(customers.userId, userId),
        });
    }

    /**
     * Creates a new customer profile.
     *
     * @param data Customer profile data.
     * @param db Database connection or transaction to use.
     * @returns The newly created customer profile.
     */
    async create(
        data: NewCustomer,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer> {
        const [customer] = await db.insert(customers).values(data).returning();

        return customer;
    }
}
