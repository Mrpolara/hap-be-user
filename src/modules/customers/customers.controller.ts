// src/modules/customers/customers.controller.ts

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
import type { CustomerApiResponse } from './customers.types';
import type { Customer } from '@/database/types';

@Controller('customers')
@UseGuards(JwtAuthGuard)
export class CustomersController {
    constructor(private readonly customersService: CustomersService) {}

    @Get('me')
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

    @Patch('me')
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
