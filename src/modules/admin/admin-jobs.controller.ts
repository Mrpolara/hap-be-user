import { apiSuccess } from '@/common/http/api-envelope';
import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminJobsService } from './admin-jobs.service';
import { RunAdminJobRequestDto } from './dto/run-admin-job.request.dto';

/*
 * Ops job status and run-now under /api/v1/admin/jobs.
 * platform_admin only. Does not expose migrate, seed:admin, or perf scripts.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin')
@Controller({ path: 'admin/jobs', version: '1' })
export class AdminJobsController {
    constructor(private readonly jobs: AdminJobsService) {}

    @Get()
    @ApiOkResponse()
    async status() {
        return apiSuccess(
            'Job status retrieved successfully',
            await this.jobs.status(),
        );
    }

    @Post('run-now')
    @ApiOkResponse()
    async runNow(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: RunAdminJobRequestDto,
    ) {
        return apiSuccess(
            'Job run accepted',
            await this.jobs.runNow(actor.userId, body.jobName),
        );
    }
}
