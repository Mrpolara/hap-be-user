/*
 * Database access for feature modules.
 * Exports the transaction helper used by services. Feature code does not open
 * its own pool.
 */
import { Module } from '@nestjs/common';

import { DatabaseLifecycleService } from './database-lifecycle.service';
import { DatabaseTransaction } from './database-transaction.service';
import { databaseProviders } from './database.providers';
import { DRIZZLE_DB, PG_POOL } from './database.constants';

@Module({
    providers: [
        ...databaseProviders,
        DatabaseLifecycleService,
        DatabaseTransaction,
    ],
    exports: [DRIZZLE_DB, PG_POOL, DatabaseTransaction],
})
export class DatabaseModule {}
