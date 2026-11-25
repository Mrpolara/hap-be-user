import { apiSuccess } from '@/common/http/api-envelope';
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Public } from '@/modules/auth/decorators/public.decorator';

import { ResolveCityRequestDto } from './dto/resolve-city.request.dto';
import { LocationsService } from './locations.service';

/*
 * Country, state, and city catalog under /api/v1/locations.
 * The three list routes are public. Resolve requires a bearer token because
 * it inserts a cities row. The body must match country-state-city.
 */
@ApiTags('Locations')
@Controller({ path: 'locations', version: '1' })
export class LocationsController {
    constructor(private readonly locations: LocationsService) {}

    @Public()
    @Get('countries')
    @ApiOkResponse()
    countries() {
        return apiSuccess(
            'Countries retrieved successfully',
            this.locations.countries(),
        );
    }

    @Public()
    @Get('countries/:countryCode/states')
    @ApiOkResponse()
    states(@Param('countryCode') countryCode: string) {
        return apiSuccess(
            'States retrieved successfully',
            this.locations.states(countryCode),
        );
    }

    @Public()
    @Get('countries/:countryCode/states/:stateCode/cities')
    @ApiOkResponse()
    cities(
        @Param('countryCode') countryCode: string,
        @Param('stateCode') stateCode: string,
    ) {
        return apiSuccess(
            'Cities retrieved successfully',
            this.locations.cities(countryCode, stateCode),
        );
    }

    @Post('cities')
    @ApiBearerAuth()
    @ApiOkResponse()
    async resolve(@Body() body: ResolveCityRequestDto) {
        return apiSuccess(
            'City saved successfully',
            await this.locations.resolve(body),
        );
    }
}
