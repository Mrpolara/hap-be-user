// src/modules/customers/customers-bookings/customers-bookings.controller.ts

import {
    ApiBearerAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Controller, Get, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';

import { CustomersBookingsService } from './customers-bookings.service';
import { CUSTOMER_BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';

import type { FastifyRequest } from 'fastify';
import type { CustomerBookingsListResponse } from './customers-bookings.types';

/**
 * Handles authenticated customer booking endpoints.
 *
 * Provides access to bookings belonging to the authenticated customer.
 */
@ApiTags('Customer Bookings')
@ApiBearerAuth()
@Controller({
    path: 'customers/me/bookings',
    version: '1',
})
@UseGuards(JwtAuthGuard)
export class CustomersBookingsController {
    constructor(
        private readonly customersBookingsService: CustomersBookingsService,
    ) {}

    /**
     * Retrieves all bookings belonging to the authenticated customer.
     *
     * @param request Fastify request containing the authenticated user's ID.
     * @returns The customer's bookings.
     */
    @Get()
    @ApiOperation({
        summary: 'Get my bookings',
        description:
            'Retrieves all bookings associated with the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_BOOKING_RESPONSE_MESSAGES.CUSTOMER_BOOKINGS_RETRIEVED_SUCCESSFULLY,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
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
