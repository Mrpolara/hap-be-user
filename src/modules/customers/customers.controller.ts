// src/modules/customers/customers.controller.ts

import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Patch,
    Post,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBadRequestResponse,
    ApiBearerAuth,
    ApiConflictResponse,
    ApiCreatedResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';

import { UpdateCustomerProfileRequestDto } from './dto/request/update-customer-profile.request.dto';
import { GetCustomerProfileResponseDto } from './dto/response/get-customer-profile.response.dto';
import { UpdateCustomerProfileResponseDto } from './dto/response/update-customer-profile.response.dto';
import { CustomersService } from './customers.service';
import { CUSTOMER_RESPONSE_MESSAGES } from './response-messages.constants';
import { CreateCustomerProfileResponseDto } from './dto/response/create-customer-profile.response.dto';
import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import type { CustomerApiResponse } from './customers.types';

@ApiTags('Customers')
@ApiBearerAuth()
@Controller({
    path: '',
    version: '1',
})
export class CustomersController {
    constructor(private readonly customersService: CustomersService) {}

    /**
     * Retrieves the complete profile of the authenticated customer.
     *
     * Includes both the associated user profile and customer-specific
     * profile information.
     *
     * @param user Authenticated user context extracted from the access token.
     * @returns The complete authenticated customer profile.
     */
    @Get('me')
    @UseGuards(JwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get customer profile',
        description:
            'Retrieves the profile of the currently authenticated customer.',
    })
    @ApiOkResponse({
        description: 'Customer profile retrieved successfully.',
        type: GetCustomerProfileResponseDto,
    })
    async getMe(
        @CurrentUser() user: AuthenticatedUser,
    ): Promise<CustomerApiResponse> {
        const profile = await this.customersService.getProfile(user.userId);

        return {
            success: true,
            message:
                CUSTOMER_RESPONSE_MESSAGES.CUSTOMER_PROFILE_RETRIEVED_SUCCESSFULLY,
            data: profile,
        };
    }

    /**
     * Creates a customer profile for the authenticated user.
     *
     * @param user Authenticated user context extracted from the access token.
     * @returns The newly created customer profile.
     */
    @Post('me')
    @UseGuards(JwtAuthGuard)
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Create customer profile',
        description:
            'Creates a customer profile for the currently authenticated user.',
    })
    @ApiCreatedResponse({
        description: 'Customer profile created successfully.',
        type: CreateCustomerProfileResponseDto,
    })
    @ApiConflictResponse({
        description: 'Customer profile already exists.',
    })
    async createMe(
        @CurrentUser() user: AuthenticatedUser,
    ): Promise<CustomerApiResponse> {
        const profile = await this.customersService.createProfile(user.userId);

        return {
            success: true,
            message:
                CUSTOMER_RESPONSE_MESSAGES.CUSTOMER_PROFILE_CREATED_SUCCESSFULLY,
            data: profile,
        };
    }

    /**
     * Updates the editable profile information of the authenticated customer.
     *
     * Only supplied fields are updated. Customer account status, KYC
     * information, documents, phone number, and email address are not
     * modified by this endpoint.
     *
     * @param user Authenticated user context extracted from the access token.
     * @param body Editable customer profile fields.
     * @returns The updated user profile.
     */
    @Patch('me')
    @UseGuards(JwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Update customer profile',
        description:
            'Updates the editable profile information of the currently authenticated customer. Only supplied fields are updated.',
    })
    @ApiOkResponse({
        description: 'Customer profile updated successfully.',
        type: UpdateCustomerProfileResponseDto,
    })
    @ApiBadRequestResponse({
        description: 'At least one editable profile field must be provided.',
    })
    @ApiNotFoundResponse({
        description: 'Customer profile not found.',
    })
    async updateMe(
        @CurrentUser() user: AuthenticatedUser,
        @Body() body: UpdateCustomerProfileRequestDto,
    ): Promise<CustomerApiResponse> {
        const profile = await this.customersService.updateProfile(
            user.userId,
            body,
        );

        return {
            success: true,
            message:
                CUSTOMER_RESPONSE_MESSAGES.CUSTOMER_PROFILE_UPDATED_SUCCESSFULLY,
            data: profile,
        };
    }
}
