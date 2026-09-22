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

@Injectable()
export class CustomersRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    async findById(
        customerId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer | undefined> {
        return db.query.customers.findFirst({
            where: eq(customers.id, customerId),
        });
    }

    async findByUserId(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer | undefined> {
        return db.query.customers.findFirst({
            where: eq(customers.userId, userId),
        });
    }

    async create(
        data: NewCustomer,
        db: DrizzleDbOrTx = this.db,
    ): Promise<Customer> {
        const [customer] = await db.insert(customers).values(data).returning();

        return customer;
    }
}
