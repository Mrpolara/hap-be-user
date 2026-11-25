/*
 * Process probes outside /api/v1.
 * This module is the comment-policy example: module, controller, service,
 * and repository each state why they exist. Probe JSON stays on the Terminus
 * contract because these routes are not product API responses.
 */
import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';

import { DatabaseModule } from '@/database/database.module';

import { HealthController } from './health.controller';
import { HealthRepository } from './health.repository';
import { HealthService } from './health.service';

@Module({
    imports: [TerminusModule, DatabaseModule],
    controllers: [HealthController],
    providers: [HealthRepository, HealthService],
})
export class HealthModule {}
