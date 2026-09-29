// src/database/database.module.ts

import { Module } from '@nestjs/common';

import { DatabaseLifecycleService } from './database-lifecycle.service';
import { databaseProviders } from './database.providers';
import { DRIZZLE_DB, PG_POOL } from './database.constants';

@Module({
    providers: [...databaseProviders, DatabaseLifecycleService],
    exports: [DRIZZLE_DB, PG_POOL],
})
export class DatabaseModule {}
