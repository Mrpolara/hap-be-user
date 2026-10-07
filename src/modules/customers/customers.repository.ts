// src/modules/customers/customers.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import { customers } from '@/database/schema';
import type { Customer } from '@/database/types';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';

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
     * Creates a customer profile for the specified user.
     *
     * @param userId User ID associated with the customer profile.
     * @param db Database connection or transaction to use.
     * @returns The newly created customer profile.
     */
    async createProfile(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer> {
        const [customer] = await db
            .insert(customers)
            .values({
                userId,
                accountStatus: 'pending',
                kycStatus: 'pending',
                verifiedAt: null,
            })
            .returning();

        return customer;
    }

    /**
     * Finds the complete customer profile by the associated user ID.
     *
     * Includes both the user profile information and customer-specific
     * profile information.
     *
     * @param userId User ID associated with the customer profile.
     * @param db Database connection or transaction to use.
     * @returns The combined user and customer profile when found,
     * otherwise undefined.
     */
    async findProfileByUserId(userId: string, db: DrizzleDbOrTx = this.db) {
        return db.query.customers.findFirst({
            where: eq(customers.userId, userId),
            with: {
                user: true,
                documents: true,
            },
        });
    }

    /**
     * Finds a customer profile by user ID or creates one when it does not exist.
     *
     * Uses the customer user ID unique constraint to safely handle concurrent
     * requests attempting to create the same customer profile.
     *
     * @param userId User ID associated with the customer profile.
     * @param db Database connection or transaction to use.
     * @returns The existing or newly created customer profile.
     */
    async findOrCreateProfile(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer> {
        const [createdCustomer] = await db
            .insert(customers)
            .values({
                userId,
                accountStatus: 'pending',
                kycStatus: 'pending',
                verifiedAt: null,
            })
            .onConflictDoNothing({ target: customers.userId })
            .returning();

        if (createdCustomer) return createdCustomer;

        const existingCustomer = await this.findByUserId(userId, db);

        if (!existingCustomer)
            throw new Error(
                'Customer profile could not be created or retrieved',
            );

        return existingCustomer;
    }
}
