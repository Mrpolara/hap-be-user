import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminFeaturesService } from './admin-features.service';
import { CreateAdminFeatureRequestDto } from './dto/create-admin-feature.request.dto';
import { ListAdminFeaturesQueryDto } from './dto/list-admin-features.query.dto';
import { PatchAdminFeatureRequestDto } from './dto/patch-admin-feature.request.dto';

/*
 * master_features catalog under /api/v1/admin/features.
 * List readable by both admin roles; create/patch are platform_admin only.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Controller({ path: 'admin/features', version: '1' })
export class AdminFeaturesController {
    constructor(private readonly features: AdminFeaturesService) {}

    @Get()
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async list(@Query() query: ListAdminFeaturesQueryDto) {
        return apiSuccess(
            'Features retrieved successfully',
            await this.features.list(query),
        );
    }

    @Post()
    @Roles('platform_admin')
    @ApiOkResponse()
    async create(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: CreateAdminFeatureRequestDto,
    ) {
        return apiSuccess(
            'Feature created successfully',
            await this.features.create(actor.userId, body),
        );
    }

    @Patch(':id')
    @Roles('platform_admin')
    @ApiOkResponse()
    async patch(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Body() body: PatchAdminFeatureRequestDto,
    ) {
        return apiSuccess(
            'Feature updated successfully',
            await this.features.patch(actor.userId, id, body),
        );
    }
}
