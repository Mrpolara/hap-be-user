// src/modules/customers/customers-addresses/customers-addresses.controller.ts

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

@Controller('customers/me/addresses')
@UseGuards(JwtAuthGuard)
export class CustomersAddressesController {
    constructor(
        private readonly customersAddressesService: CustomersAddressesService,
    ) {}

    @Get()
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

    @Post()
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
