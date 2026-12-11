import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminUsersService } from './admin-users.service';
import { AdminRoleRequestDto } from './dto/admin-role.request.dto';
import { ListAdminStaffQueryDto } from './dto/list-admin-staff.query.dto';
import { SuspendUserRequestDto } from './dto/suspend-user.request.dto';

/*
 * User lifecycle and staff access under /api/v1/admin/users and /admin/staff.
 * Suspend and role mutations are platform_admin only.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Controller({ path: 'admin', version: '1' })
export class AdminUsersController {
    constructor(private readonly users: AdminUsersService) {}

    /*
     * Staff holders for the access-management screen.
     */
    @Get('staff')
    @Roles('platform_admin')
    @ApiOkResponse()
    async listStaff(@Query() query: ListAdminStaffQueryDto) {
        return apiSuccess(
            'Staff retrieved successfully',
            await this.users.listStaff(query),
        );
    }

    @Post('users/:id/suspend')
    @Roles('platform_admin')
    @ApiOkResponse()
    async suspend(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) userId: string,
        @Body() body: SuspendUserRequestDto,
    ) {
        return apiSuccess(
            'User suspended successfully',
            await this.users.suspend(actor.userId, userId, body.reason),
        );
    }

    @Post('users/:id/unsuspend')
    @Roles('platform_admin')
    @ApiOkResponse()
    async unsuspend(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) userId: string,
    ) {
        return apiSuccess(
            'User unsuspended successfully',
            await this.users.unsuspend(actor.userId, userId),
        );
    }

    @Post('users/:id/roles/grant')
    @Roles('platform_admin')
    @ApiOkResponse()
    async grantRole(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) userId: string,
        @Body() body: AdminRoleRequestDto,
    ) {
        return apiSuccess(
            'Role granted successfully',
            await this.users.grantRole(actor.userId, userId, body.role),
        );
    }

    @Post('users/:id/roles/revoke')
    @Roles('platform_admin')
    @ApiOkResponse()
    async revokeRole(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) userId: string,
        @Body() body: AdminRoleRequestDto,
    ) {
        return apiSuccess(
            'Role revoked successfully',
            await this.users.revokeRole(actor.userId, userId, body.role),
        );
    }
}
