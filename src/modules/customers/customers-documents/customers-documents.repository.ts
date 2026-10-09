// src/modules/customers/documents/customers-documents.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { customerDocuments } from '@/database/schema';
import type { CustomerDocument, NewCustomerDocument } from '@/database/types';

/**
 * Provides database operations for customer documents.
 *
 * This repository is responsible only for persistence and does not
 * contain customer-facing business logic.
 */
@Injectable()
export class CustomersDocumentsRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Retrieves all documents belonging to a customer.
     *
     * Results are ordered from newest to oldest based on creation time.
     *
     * @param customerId Customer profile ID.
     * @param db Database connection or transaction to use.
     * @returns All documents belonging to the customer.
     */
    async findByCustomerId(
        customerId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<CustomerDocument[]> {
        return db
            .select()
            .from(customerDocuments)
            .where(eq(customerDocuments.customerId, customerId))
            .orderBy(desc(customerDocuments.createdAt));
    }

    /**
     * Creates a new customer document.
     *
     * @param data Customer document data including the customer ID.
     * @param db Database connection or transaction to use.
     * @returns The newly created customer document.
     */
    async create(
        data: NewCustomerDocument,
        db: DrizzleDbOrTx = this.db,
    ): Promise<CustomerDocument> {
        const [document] = await db
            .insert(customerDocuments)
            .values(data)
            .returning();

        return document;
    }
}
