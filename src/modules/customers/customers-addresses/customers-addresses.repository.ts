// src/modules/customers/customers-addresses/customers-addresses.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { customerAddresses } from '@/database/schema';
import type { CustomerAddress, NewCustomerAddress } from '@/database/types';

/**
 * Provides database operations for customer addresses.
 *
 * This repository is responsible only for persistence and does not
 * contain customer-facing business logic.
 */
@Injectable()
export class CustomersAddressesRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Retrieves all addresses belonging to a customer.
     *
     * Results are ordered from newest to oldest based on creation time.
     *
     * @param customerId Customer profile ID.
     * @param db Database connection or transaction to use.
     * @returns All addresses belonging to the customer.
     */
    async findByCustomerId(
        customerId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<CustomerAddress[]> {
        return db
            .select()
            .from(customerAddresses)
            .where(eq(customerAddresses.customerId, customerId))
            .orderBy(desc(customerAddresses.createdAt));
    }

    /**
     * Creates a new customer address.
     *
     * @param data Customer address data including the customer ID.
     * @param db Database connection or transaction to use.
     * @returns The newly created customer address.
     */
    async create(
        data: NewCustomerAddress,
        db: DrizzleDbOrTx = this.db,
    ): Promise<CustomerAddress> {
        const [address] = await db
            .insert(customerAddresses)
            .values(data)
            .returning();

        return address;
    }
}
