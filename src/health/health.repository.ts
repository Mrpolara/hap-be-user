import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';

/*
 * Database probe. The raw SELECT is intentional: it checks that the connection
 * can execute SQL, not that a product table exists.
 */
@Injectable()
export class HealthRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * SELECT 1. No row mapping. A thrown driver error fails the readiness check.
     */
    async ping(): Promise<void> {
        await this.db.execute(sql`select 1`);
    }
}
