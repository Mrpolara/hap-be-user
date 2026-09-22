// src/modules/customers/customers-bookings/customers-bookings.controller.ts

import { Controller, Get, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';

import { CustomersBookingsService } from './customers-bookings.service';
import { CUSTOMER_BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';

import type { FastifyRequest } from 'fastify';
import type { CustomerBookingsListResponse } from './customers-bookings.types';

@Controller('customers/me/bookings')
@UseGuards(JwtAuthGuard)
export class CustomersBookingsController {
    constructor(
        private readonly customersBookingsService: CustomersBookingsService,
    ) {}

    @Get()
    async getMyBookings(
        @Req() request: FastifyRequest,
    ): Promise<CustomerBookingsListResponse> {
        const bookings = await this.customersBookingsService.findByUserId(
            request.user.userId,
        );

        return {
            success: true,
            message:
                CUSTOMER_BOOKING_RESPONSE_MESSAGES.CUSTOMER_BOOKINGS_RETRIEVED_SUCCESSFULLY,
            data: bookings,
        };
    }
}
