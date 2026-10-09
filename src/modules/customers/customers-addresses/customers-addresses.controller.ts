// src/modules/customers/customers-addresses/customers-addresses.controller.ts

import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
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

import type { User } from '@/database/types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { CustomersAddressesService } from './customers-addresses.service';
import { CreateCustomerAddressRequestDto } from './dto/request/create-customer-address.request.dto';
import { CreateCustomerAddressResponseDto } from './dto/response/create-customer-address.response.dto';
import { GetCustomerAddressesResponseDto } from './dto/response/get-customer-addresses.response.dto';
import { CUSTOMER_ADDRESS_RESPONSE_MESSAGES } from './response-messages.constants';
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
    path: '',
    version: '1',
})
export class CustomersAddressesController {
    constructor(
        private readonly customersAddressesService: CustomersAddressesService,
    ) {}

    /**
     * Retrieves all addresses belonging to the authenticated customer.
     *
     * @param user Authenticated user.
     * @returns The customer's saved addresses.
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get my addresses',
        description:
            'Retrieves all addresses associated with the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_ADDRESS_RESPONSE_MESSAGES.CUSTOMER_ADDRESSES_RETRIEVED_SUCCESSFULLY,
        type: GetCustomerAddressesResponseDto,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyAddresses(
        @CurrentUser() user: User,
    ): Promise<CustomerAddressesListResponse> {
        const addresses = await this.customersAddressesService.findByUserId(
            user.id,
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
     * @param user Authenticated user.
     * @param dto Address data supplied by the customer.
     * @returns The newly created customer address.
     */
    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Create my address',
        description: 'Creates a new address for the authenticated customer.',
    })
    @ApiCreatedResponse({
        description:
            CUSTOMER_ADDRESS_RESPONSE_MESSAGES.CUSTOMER_ADDRESS_CREATED_SUCCESSFULLY,
        type: CreateCustomerAddressResponseDto,
    })
    @ApiBadRequestResponse({
        description: 'The supplied address data is invalid.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async createMyAddress(
        @CurrentUser() user: User,
        @Body() dto: CreateCustomerAddressRequestDto,
    ): Promise<CustomerAddressResponse> {
        const address = await this.customersAddressesService.create(
            user.id,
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
