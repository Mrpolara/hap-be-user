import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminAccountsService } from './accounts.service';
import { ListAdminOwnersQueryDto } from './dto/list-admin-owners.query.dto';
import { PatchOwnerVerificationRequestDto } from './dto/patch-owner-verification.request.dto';

/*
 * Owner directory under /api/v1/admin/owners.
 * Default-deny JWT. Reads allow platform_admin and sub_admin.
 * verification_status mutate is platform_admin only (KYC-sensitive).
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Controller({ path: 'admin/owners', version: '1' })
export class OwnersController {
    constructor(private readonly accounts: AdminAccountsService) {}

    /*
     * Owner list with search, sort whitelist, filters, and pagination.
     * payoutAccountPresent is boolean only.
     */
    @Get()
    @Roles('platform_admin', 'sub_admin')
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
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async get(@Param('id', new ParseUUIDPipe()) id: string) {
        return apiSuccess(
            'Owner retrieved successfully',
            await this.accounts.getOwner(id),
        );
    }

    /*
     * Sets owner_profiles.verification_status with audit.
     * platform_admin only.
     */
    @Patch(':id/verification-status')
    @Roles('platform_admin')
    @ApiOkResponse()
    async patchVerification(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Body() body: PatchOwnerVerificationRequestDto,
    ) {
        return apiSuccess(
            'Owner verification status updated successfully',
            await this.accounts.updateOwnerVerification(
                actor.userId,
                id,
                body.status,
                body.reason,
            ),
        );
    }
}
