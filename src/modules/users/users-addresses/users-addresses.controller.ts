// src/modules/users/users-addresses/users-addresses.controller.ts

import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBadRequestResponse,
    ApiBearerAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { UsersAddressesService } from './users-addresses.service';
import { CreateUserAddressRequestDto } from './dto/request/create-user-address.request.dto';
import { CreateUserAddressResponseDto } from './dto/response/create-user-address.response.dto';
import { GetUserAddressesResponseDto } from './dto/response/get-user-addresses.response.dto';
import { USER_ADDRESS_RESPONSE_MESSAGES } from './response-messages.constants';
import type {
    UserAddressResponse,
    UserAddressesListResponse,
} from './users-addresses.types';

/*
 * Authenticated addresses under /api/v1/users/me/addresses.
 * Default-deny JWT. The service resolves ownership from the caller, not from a client user id.
 */
@ApiTags('User Addresses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
    path: 'users/me/addresses',
    version: '1',
})
export class UsersAddressesController {
    constructor(
        private readonly usersAddressesService: UsersAddressesService,
    ) {}

    @Get()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get my addresses',
        description:
            'Retrieves all addresses associated with the authenticated user.',
    })
    @ApiOkResponse({
        description:
            USER_ADDRESS_RESPONSE_MESSAGES.USER_ADDRESSES_RETRIEVED_SUCCESSFULLY,
        type: GetUserAddressesResponseDto,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyAddresses(
        @CurrentUser() user: AuthenticatedUser,
    ): Promise<UserAddressesListResponse> {
        const addresses = await this.usersAddressesService.findByUserId(
            user.userId,
        );

        return apiSuccess(
            USER_ADDRESS_RESPONSE_MESSAGES.USER_ADDRESSES_RETRIEVED_SUCCESSFULLY,
            addresses,
        );
    }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Create my address',
        description: 'Creates a new address for the authenticated user.',
    })
    @ApiCreatedResponse({
        description:
            USER_ADDRESS_RESPONSE_MESSAGES.USER_ADDRESS_CREATED_SUCCESSFULLY,
        type: CreateUserAddressResponseDto,
    })
    @ApiBadRequestResponse({
        description: 'The supplied address data is invalid.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async createMyAddress(
        @CurrentUser() user: AuthenticatedUser,
        @Body() dto: CreateUserAddressRequestDto,
    ): Promise<UserAddressResponse> {
        const address = await this.usersAddressesService.create(
            user.userId,
            dto,
        );

        return apiSuccess(
            USER_ADDRESS_RESPONSE_MESSAGES.USER_ADDRESS_CREATED_SUCCESSFULLY,
            address,
        );
    }
}
