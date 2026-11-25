/*
 * Liveness, readiness, and database probes.
 * @Public because orchestrators call them without a JWT. Responses are Terminus
 * results, not the /api/v1 success envelope.
 */
import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import {
    HealthCheck,
    HealthCheckResult,
    HealthCheckService,
} from '@nestjs/terminus';

import { HealthResponseDto } from './dto/health-response.dto';
import { HealthService } from './health.service';
import { Public } from '@/modules/auth/decorators/public.decorator';

@ApiTags('Health')
@Public()
@Controller({
    path: 'health',
    version: VERSION_NEUTRAL,
})
export class HealthController {
    constructor(
        private readonly health: HealthCheckService,
        private readonly healthService: HealthService,
    ) {}

    @Get('live')
    @HealthCheck()
    @ApiResponse({
        status: 200,
        type: HealthResponseDto,
    })
    live(): Promise<HealthCheckResult> {
        return this.health.check([]);
    }

    @Get('ready')
    @HealthCheck()
    @ApiResponse({
        status: 200,
        type: HealthResponseDto,
    })
    @ApiResponse({
        status: 503,
        type: HealthResponseDto,
    })
    ready(): Promise<HealthCheckResult> {
        return this.health.check([() => this.healthService.checkDatabase()]);
    }

    @Get('db')
    @HealthCheck()
    @ApiResponse({
        status: 200,
        type: HealthResponseDto,
    })
    @ApiResponse({
        status: 503,
        type: HealthResponseDto,
    })
    db(): Promise<HealthCheckResult> {
        return this.health.check([() => this.healthService.checkDatabase()]);
    }

    @Get()
    @HealthCheck()
    @ApiResponse({
        status: 200,
        type: HealthResponseDto,
    })
    @ApiResponse({
        status: 503,
        type: HealthResponseDto,
    })
    appHealth(): Promise<HealthCheckResult> {
        return this.health.check([() => this.healthService.checkDatabase()]);
    }
}
