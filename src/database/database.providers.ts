// src/database/database.providers.ts

import type { ConfigType } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { databaseConfig } from './database.config';
import { DRIZZLE_DB, PG_POOL } from './database.constants';
import * as schema from './schema';

export const databaseProviders = [
    {
        provide: PG_POOL,
        inject: [databaseConfig.KEY],
        useFactory: (config: ConfigType<typeof databaseConfig>): Pool =>
            new Pool({
                connectionString: config.url,
            }),
    },
    {
        provide: DRIZZLE_DB,
        inject: [PG_POOL],
        useFactory: (pool: Pool) =>
            drizzle({
                client: pool,
                schema,
            }),
    },
];
