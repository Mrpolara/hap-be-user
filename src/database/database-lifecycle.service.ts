// src/database/database-lifecycle.service.ts

import {
    Inject,
    Injectable,
    OnApplicationBootstrap,
    OnApplicationShutdown,
} from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';

import { PG_POOL } from './database.constants';

@Injectable()
export class DatabaseLifecycleService
    implements OnApplicationBootstrap, OnApplicationShutdown
{
    constructor(
        @Inject(PG_POOL)
        private readonly pool: Pool,

        @InjectPinoLogger(DatabaseLifecycleService.name)
        private readonly logger: PinoLogger,
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        await this.pool.query('SELECT 1');

        this.logger.info('Database connected successfully');
    }

    async onApplicationShutdown(): Promise<void> {
        await this.pool.end();

        this.logger.info('Database connection pool closed');
    }
}
