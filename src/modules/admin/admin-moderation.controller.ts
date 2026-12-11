import { apiSuccess } from '@/common/http/api-envelope';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminModerationService } from './admin-moderation.service';
import { ListAdminAuditLogsQueryDto } from './dto/list-admin-audit-logs.query.dto';

/*
 * Admin audit and compliance reads under /api/v1/admin/...
 * platform_admin only — audit and erasure are restricted like settings.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin')
@Controller({ path: 'admin', version: '1' })
export class AdminModerationController {
    constructor(private readonly moderation: AdminModerationService) {}

    /*
     * Audit log viewer with actor/entity/date filters and list contract.
     */
    @Get('audit-logs')
    @ApiOkResponse()
    async listAuditLogs(@Query() query: ListAdminAuditLogsQueryDto) {
        return apiSuccess(
            'Audit logs retrieved successfully',
            await this.moderation.listAuditLogs(query),
        );
    }

    /*
     * Read-only erasure eligibility report. Never deletes.
     */
    @Get('erasure-report')
    @ApiOkResponse()
    async erasureReport() {
        return apiSuccess(
            'Erasure eligibility report retrieved successfully',
            await this.moderation.erasureReport(),
        );
    }
}
