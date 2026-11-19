import { apiSuccess } from '@/common/http/api-envelope';
import { Body, Controller, Get, Patch, Post, Put } from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiTags,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { CreateOwnerProfileRequestDto } from './dto/request/create-owner-profile.request.dto';
import { UpdateOwnerPayoutRequestDto } from './dto/request/update-owner-payout.request.dto';
import { UpdateOwnerProfileRequestDto } from './dto/request/update-owner-profile.request.dto';
import { OwnerProfileResponseDto } from './dto/response/owner-profile.response.dto';
import { OWNER_RESPONSE_MESSAGES } from './response-messages.constants';
import { OwnersService } from './owners.service';
import { OwnersVehiclesService } from './owners-vehicles.service';

/*
 * Owner profile, payout reference, and owner booking list under /api/v1/owners.
 * Default-deny JWT. Profile reads and payout updates require the owner role,
 * which the guard loads from the database.
 */
@Controller({
    path: 'owners',
    version: '1',
})
@ApiTags('Owners')
@ApiBearerAuth()
export class OwnersController {
    constructor(
        private readonly ownersService: OwnersService,
        private readonly vehiclesService: OwnersVehiclesService,
    ) {}

    @Get('bookings')
    @Roles('owner')
    @ApiOkResponse()
    async getBookings(@CurrentUser() actor: AuthenticatedUser) {
        return apiSuccess(
            'Owner bookings retrieved successfully',
            await this.vehiclesService.listBookings(actor.userId),
        );
    }

    @Post('me')
    @ApiCreatedResponse({ type: OwnerProfileResponseDto })
    async becomeOwner(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: CreateOwnerProfileRequestDto,
    ): Promise<OwnerProfileResponseDto> {
        return apiSuccess(
            OWNER_RESPONSE_MESSAGES.PROFILE_CREATED,
            await this.ownersService.becomeOwner(
                actor.userId,
                body.displayName,
            ),
        );
    }

    @Get('me')
    @Roles('owner')
    @ApiOkResponse({ type: OwnerProfileResponseDto })
    async getProfile(
        @CurrentUser() actor: AuthenticatedUser,
    ): Promise<OwnerProfileResponseDto> {
        return apiSuccess(
            OWNER_RESPONSE_MESSAGES.PROFILE_RETRIEVED,
            await this.ownersService.getProfile(actor.userId),
        );
    }

    @Patch('me')
    @Roles('owner')
    @ApiOkResponse({ type: OwnerProfileResponseDto })
    async updateProfile(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: UpdateOwnerProfileRequestDto,
    ): Promise<OwnerProfileResponseDto> {
        return apiSuccess(
            OWNER_RESPONSE_MESSAGES.PROFILE_UPDATED,
            await this.ownersService.updateProfile(
                actor.userId,
                body.displayName!,
            ),
        );
    }

    @Put('me/payout-details')
    @Roles('owner')
    @ApiOkResponse({ type: OwnerProfileResponseDto })
    async updatePayoutDetails(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: UpdateOwnerPayoutRequestDto,
    ): Promise<OwnerProfileResponseDto> {
        return apiSuccess(
            OWNER_RESPONSE_MESSAGES.PAYOUT_UPDATED,
            await this.ownersService.updatePayoutDetails(
                actor.userId,
                body.payoutAccountRef,
            ),
        );
    }
}
