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

@Injectable()
export class CustomersBookingsRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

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
