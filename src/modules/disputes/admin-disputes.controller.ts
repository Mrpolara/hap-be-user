import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { DisputesService } from './disputes.service';
import { DisputeResolvedResponseDto } from './dto/dispute-swagger.response.dto';
import { ListAdminDisputesQueryDto } from './dto/list-admin-disputes.query.dto';
import { ResolveDisputeRequestDto } from './dto/resolve-dispute.request.dto';
import { DISPUTE_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Admin dispute resolution under /api/v1/admin/disputes/:id/resolve.
 * Default-deny JWT. Only platform_admin and sub_admin, loaded from the
 * database, may resolve. Opening a dispute is not on this controller.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin', 'sub_admin')
@Controller({ path: 'admin/disputes', version: '1' })
export class AdminDisputesController {
    constructor(private readonly disputes: DisputesService) {}

    /*
     * Dispute queue with search, sort whitelist, filters, and pagination.
     * No status returns open rows. platform_admin and sub_admin.
     */
    @Get()
    @ApiOkResponse()
    async list(@Query() query: ListAdminDisputesQueryDto) {
        return apiSuccess(
            DISPUTE_RESPONSE_MESSAGES.LIST,
            await this.disputes.list(query),
        );
    }

    @Post(':id/resolve')
    @HttpCode(200)
    @ApiOkResponse({ type: DisputeResolvedResponseDto })
    async resolve(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Body() body: ResolveDisputeRequestDto,
    ) {
        return apiSuccess(
            DISPUTE_RESPONSE_MESSAGES.RESOLVED,
            await this.disputes.resolve(actor.userId, id, body),
        );
    }
}
