// src/modules/customers/customers.controller.ts

import {
    ApiBearerAuth,
    ApiBadRequestResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
    Body,
    Controller,
    Get,
    NotFoundException,
    Patch,
    Req,
    UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';

import { CUSTOMER_RESPONSE_MESSAGES } from './response-messages.constants';
import { CustomersService } from './customers.service';
import { UpdateCustomerProfileDto } from './dto/update-customer-profile.dto';

import type { FastifyRequest } from 'fastify';
import type { Customer } from '@/database/types';
import type { CustomerApiResponse } from './customers.types';

/**
 * Handles authenticated customer profile endpoints.
 *
 * Provides access to the authenticated customer's profile and
 * allows supported profile fields to be updated.
 */
@ApiTags('Customers')
@ApiBearerAuth()
@Controller({
    path: 'customers',
    version: '1',
})
@UseGuards(JwtAuthGuard)
export class CustomersController {
    constructor(private readonly customersService: CustomersService) {}

    /**
     * Retrieves the authenticated customer's profile.
     *
     * @param request Fastify request containing the authenticated user's ID.
     * @returns The authenticated customer's profile.
     * @throws NotFoundException When the customer profile does not exist.
     */
    @Get('me')
    @ApiOperation({
        summary: 'Get my customer profile',
        description:
            'Retrieves the customer profile associated with the authenticated user.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_RESPONSE_MESSAGES.CUSTOMER_PROFILE_RETRIEVED_SUCCESSFULLY,
    })
    @ApiNotFoundResponse({
        description: 'Customer profile not found.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMe(
        @Req() request: FastifyRequest,
    ): Promise<CustomerApiResponse<Customer>> {
        const customer = await this.customersService.findByUserId(
            request.user.userId,
        );

        if (!customer)
            throw new NotFoundException('Customer profile not found');

        return {
            success: true,
            message:
                CUSTOMER_RESPONSE_MESSAGES.CUSTOMER_PROFILE_RETRIEVED_SUCCESSFULLY,
            data: customer,
        };
    }

    /**
     * Updates the authenticated customer's profile.
     *
     * @param request Fastify request containing the authenticated user's ID.
     * @param dto Profile fields to update.
     * @returns The updated customer profile.
     * @throws NotFoundException When the customer profile does not exist.
     */
    @Patch('me')
    @ApiOperation({
        summary: 'Update my customer profile',
        description:
            'Updates supported profile fields for the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_RESPONSE_MESSAGES.CUSTOMER_PROFILE_UPDATED_SUCCESSFULLY,
    })
    @ApiBadRequestResponse({
        description: 'The supplied profile data is invalid.',
    })
    @ApiNotFoundResponse({
        description: 'Customer profile not found.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async updateMe(
        @Req() request: FastifyRequest,
        @Body() dto: UpdateCustomerProfileDto,
    ): Promise<CustomerApiResponse<Customer>> {
        const customer = await this.customersService.updateProfile(
            request.user.userId,
            dto,
        );

        return {
            success: true,
            message:
                CUSTOMER_RESPONSE_MESSAGES.CUSTOMER_PROFILE_UPDATED_SUCCESSFULLY,
            data: customer,
        };
    }
}
