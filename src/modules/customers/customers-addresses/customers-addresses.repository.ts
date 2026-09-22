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

@Injectable()
export class CustomersAddressesRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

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
