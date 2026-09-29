// src/modules/customers/customers-addresses/customers-addresses.controller.ts

import {
    ApiBadRequestResponse,
    ApiBearerAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';

import { CustomersAddressesService } from './customers-addresses.service';
import { CreateCustomerAddressDto } from './dto/create-customer-address.dto';
import { CUSTOMER_ADDRESS_RESPONSE_MESSAGES } from './response-messages.constants';

import type { FastifyRequest } from 'fastify';
import type {
    CustomerAddressResponse,
    CustomerAddressesListResponse,
} from './customers-addresses.types';

/**
 * Handles authenticated customer address endpoints.
 *
 * Address ownership is resolved from the authenticated user's customer profile.
 */
@ApiTags('Customer Addresses')
@ApiBearerAuth()
@Controller({
    path: 'customers/me/addresses',
    version: '1',
})
@UseGuards(JwtAuthGuard)
export class CustomersAddressesController {
    constructor(
        private readonly customersAddressesService: CustomersAddressesService,
    ) {}

    /**
     * Retrieves all addresses belonging to the authenticated customer.
     *
     * @param request Fastify request containing the authenticated user's ID.
     * @returns The customer's saved addresses.
     */
    @Get()
    @ApiOperation({
        summary: 'Get my addresses',
        description:
            'Retrieves all addresses associated with the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_ADDRESS_RESPONSE_MESSAGES.CUSTOMER_ADDRESSES_RETRIEVED_SUCCESSFULLY,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyAddresses(
        @Req() request: FastifyRequest,
    ): Promise<CustomerAddressesListResponse> {
        const addresses = await this.customersAddressesService.findByUserId(
            request.user.userId,
        );

        return {
            success: true,
            message:
                CUSTOMER_ADDRESS_RESPONSE_MESSAGES.CUSTOMER_ADDRESSES_RETRIEVED_SUCCESSFULLY,
            data: addresses,
        };
    }

    /**
     * Creates a new address for the authenticated customer.
     *
     * @param request Fastify request containing the authenticated user's ID.
     * @param dto Address data supplied by the customer.
     * @returns The newly created customer address.
     */
    @Post()
    @ApiOperation({
        summary: 'Create my address',
        description: 'Creates a new address for the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_ADDRESS_RESPONSE_MESSAGES.CUSTOMER_ADDRESS_CREATED_SUCCESSFULLY,
    })
    @ApiBadRequestResponse({
        description: 'The supplied address data is invalid.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async createMyAddress(
        @Req() request: FastifyRequest,
        @Body() dto: CreateCustomerAddressDto,
    ): Promise<CustomerAddressResponse> {
        const address = await this.customersAddressesService.create(
            request.user.userId,
            dto,
        );

        return {
            success: true,
            message:
                CUSTOMER_ADDRESS_RESPONSE_MESSAGES.CUSTOMER_ADDRESS_CREATED_SUCCESSFULLY,
            data: address,
        };
    }
}
