/*
 * Readiness check against Postgres. The indicator times out at one second
 * so a stuck database fails the probe instead of hanging the process.
 */
import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';

import { HealthRepository } from './health.repository';

@Injectable()
export class HealthService {
    constructor(
        private readonly health: HealthRepository,
        private readonly healthIndicatorService: HealthIndicatorService,
    ) {}

    /*
     * Runs SELECT 1 through the repository. Failure fails the Terminus check.
     */
    checkDatabase() {
        return this.healthIndicatorService
            .check('database')
            .attempt(async () => {
                await this.health.ping();
            })
            .withTimeout(1000);
    }
}
