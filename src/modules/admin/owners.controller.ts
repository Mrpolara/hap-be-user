import { apiSuccess } from '@/common/http/api-envelope';
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminAccountsService } from './accounts.service';
import { ListAdminOwnersQueryDto } from './dto/list-admin-owners.query.dto';

/*
 * Owner directory under /api/v1/admin/owners.
 * Default-deny JWT. platform_admin and sub_admin may read.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin', 'sub_admin')
@Controller({ path: 'admin/owners', version: '1' })
export class OwnersController {
    constructor(private readonly accounts: AdminAccountsService) {}

    /*
     * Owner list with search, sort whitelist, filters, and pagination.
     * payoutAccountPresent is boolean only.
     */
    @Get()
    @ApiOkResponse()
    async list(@Query() query: ListAdminOwnersQueryDto) {
        return apiSuccess(
            'Owners retrieved successfully',
            await this.accounts.listOwners(query),
        );
    }

    /*
     * Owner profile with KYC, verification, payout-ref presence, and fleet.
     */
    @Get(':id')
    @ApiOkResponse()
    async get(@Param('id', new ParseUUIDPipe()) id: string) {
        return apiSuccess(
            'Owner retrieved successfully',
            await this.accounts.getOwner(id),
        );
    }
}
