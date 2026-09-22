// src/modules/customers/documents/customer-documents.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { customerDocuments } from '@/database/schema';
import type { CustomerDocument, NewCustomerDocument } from '@/database/types';

@Injectable()
export class CustomerDocumentsRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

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
