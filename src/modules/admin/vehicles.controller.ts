import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { ReviewVehicleRequestDto } from './dto/review-vehicle.request.dto';
import { VehiclesService } from './vehicles.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin', 'sub_admin')
@Controller({ path: 'admin/vehicles', version: '1' })
export class VehiclesController {
    constructor(private readonly vehiclesService: VehiclesService) {}

    @Get()
    @ApiOkResponse()
    async listPending() {
        return {
            success: true,
            message: 'Pending vehicles retrieved successfully',
            data: await this.vehiclesService.listPending(),
        };
    }

    @Post(':id/approve')
    @ApiOkResponse()
    async approve(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
    ) {
        return {
            success: true,
            message: 'Vehicle approved successfully',
            data: await this.vehiclesService.approve(actor.userId, vehicleId),
        };
    }

    @Post(':id/reject')
    @ApiOkResponse()
    async reject(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: ReviewVehicleRequestDto,
    ) {
        return {
            success: true,
            message: 'Vehicle rejected successfully',
            data: await this.vehiclesService.reject(
                actor.userId,
                vehicleId,
                body.reason,
            ),
        };
    }
}
