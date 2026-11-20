import { apiSuccess } from '@/common/http/api-envelope';
import {
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Query,
    UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Public } from '@/modules/auth/decorators/public.decorator';
import { DiscoveryRateLimited } from './decorators/discovery-rate-limited.decorator';
import { DiscoveryViewer } from './decorators/discovery-viewer.decorator';
import { DiscoveryQueryDto } from './dto/discovery-query.dto';
import {
    DiscoveryListOkResponseDto,
    DiscoveryOneOkResponseDto,
} from './dto/discovery-swagger.response.dto';
import { OptionalJwtAuthGuard } from './guards/optional-jwt-auth.guard';
import { VehiclesService } from './vehicles.service';

/*
 * Public vehicle discovery under /api/v1/vehicles.
 * No credential is required. A valid bearer token adds isFavorite.
 * Anonymous responses keep ratings and omit favorite fields.
 * Both routes use the discovery rate-limit guard.
 */
@ApiTags('Vehicles')
@Public()
@DiscoveryRateLimited()
@UseGuards(OptionalJwtAuthGuard)
@Controller({ path: 'vehicles', version: '1' })
export class VehiclesController {
    constructor(private readonly vehiclesService: VehiclesService) {}

    /*
     * Active vehicles only. Filters, earthdistance, and the signed cursor
     * are applied in the service. Coordinates in the body are coarse.
     */
    @Get()
    @ApiOperation({ summary: 'Discover active vehicles' })
    @ApiOkResponse({ type: DiscoveryListOkResponseDto })
    async list(
        @Query() query: DiscoveryQueryDto,
        @DiscoveryViewer() viewer?: { userId: string },
    ) {
        return apiSuccess(
            'Vehicles retrieved successfully',
            await this.vehiclesService.list(query, viewer?.userId),
        );
    }

    /*
     * One active vehicle. Draft, inactive, and unknown ids are not found.
     * The favorite and coordinate rules match the list route.
     */
    @Get(':id')
    @ApiOperation({ summary: 'Get an active vehicle' })
    @ApiOkResponse({ type: DiscoveryOneOkResponseDto })
    async get(
        @Param('id', new ParseUUIDPipe()) id: string,
        @DiscoveryViewer() viewer?: { userId: string },
    ) {
        return apiSuccess(
            'Vehicle retrieved successfully',
            await this.vehiclesService.findOne(id, viewer?.userId),
        );
    }
}
