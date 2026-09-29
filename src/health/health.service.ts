// src/health/health.service.ts

import { Pool } from 'pg';
import { Inject, Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';

import { PG_POOL } from '@/database/database.constants';

@Injectable()
export class HealthService {
    constructor(
        @Inject(PG_POOL)
        private readonly pool: Pool,
        private readonly healthIndicatorService: HealthIndicatorService,
    ) {}

    checkDatabase() {
        return this.healthIndicatorService
            .check('database')
            .attempt(async () => {
                await this.pool.query('SELECT 1');
            })
            .withTimeout(1000);
    }
}
