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

import { ForceInactiveVehicleRequestDto } from './dto/force-inactive-vehicle.request.dto';
import { ListAdminVehiclesQueryDto } from './dto/list-admin-vehicles.query.dto';
import { ReviewVehicleRequestDto } from './dto/review-vehicle.request.dto';
import { VehiclesService } from './vehicles.service';

/*
 * Vehicle review under /api/v1/admin/vehicles.
 * Default-deny JWT. platform_admin and sub_admin roles are loaded from the database.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin', 'sub_admin')
@Controller({ path: 'admin/vehicles', version: '1' })
export class VehiclesController {
    constructor(private readonly vehiclesService: VehiclesService) {}

    /*
     * Vehicle queue with search, sort whitelist, filters, and pagination.
     * No status returns pending_verification. Pass status to list other states.
     */
    @Get()
    @ApiOkResponse()
    async list(@Query() query: ListAdminVehiclesQueryDto) {
        return apiSuccess(
            'Vehicles retrieved successfully',
            await this.vehiclesService.list(query),
        );
    }

    /*
     * Vehicle detail with images, masked docs, features, and availability blocks.
     */
    @Get(':id')
    @ApiOkResponse()
    async get(@Param('id', new ParseUUIDPipe()) vehicleId: string) {
        return apiSuccess(
            'Vehicle retrieved successfully',
            await this.vehiclesService.get(vehicleId),
        );
    }

    @Post(':id/approve')
    @ApiOkResponse()
    async approve(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
    ) {
        return apiSuccess(
            'Vehicle approved successfully',
            await this.vehiclesService.approve(actor.userId, vehicleId),
        );
    }

    @Post(':id/reject')
    @ApiOkResponse()
    async reject(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: ReviewVehicleRequestDto,
    ) {
        return apiSuccess(
            'Vehicle rejected successfully',
            await this.vehiclesService.reject(
                actor.userId,
                vehicleId,
                body.reason,
            ),
        );
    }

    /*
     * Force inactive so the listing leaves discovery. Not for pending_verification.
     */
    @Post(':id/force-inactive')
    @ApiOkResponse()
    async forceInactive(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: ForceInactiveVehicleRequestDto,
    ) {
        return apiSuccess(
            'Vehicle forced inactive successfully',
            await this.vehiclesService.forceInactive(
                actor.userId,
                vehicleId,
                body.reason,
            ),
        );
    }
}
