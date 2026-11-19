import { apiSuccess } from '@/common/http/api-envelope';
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Public } from '@/modules/auth/decorators/public.decorator';
import { DiscoveryRateLimited } from './decorators/discovery-rate-limited.decorator';
import { DiscoveryQueryDto } from './dto/discovery-query.dto';
import { VehiclesService } from './vehicles.service';

/*
 * Public vehicle discovery under /api/v1/vehicles.
 * @Public, with the discovery rate-limit guard. No favorite fields for anonymous callers.
 */
@ApiTags('Vehicles')
@Public()
@DiscoveryRateLimited()
@Controller({ path: 'vehicles', version: '1' })
export class VehiclesController {
    constructor(private readonly vehiclesService: VehiclesService) {}

    @Get()
    @ApiOperation({ summary: 'Discover active vehicles' })
    @ApiOkResponse()
    async list(@Query() query: DiscoveryQueryDto) {
        return apiSuccess(
            'Vehicles retrieved successfully',
            await this.vehiclesService.list(query),
        );
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get an active vehicle' })
    @ApiOkResponse()
    async get(@Param('id', new ParseUUIDPipe()) id: string) {
        return apiSuccess(
            'Vehicle retrieved successfully',
            await this.vehiclesService.findOne(id),
        );
    }
}
