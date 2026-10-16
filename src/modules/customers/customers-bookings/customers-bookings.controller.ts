// src/modules/customers/customers-bookings/customers-bookings.controller.ts

import {
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { CustomersBookingsService } from './customers-bookings.service';
import { GetCustomerBookingsResponseDto } from './dto/response/get-customer-bookings.response.dto';
import { CUSTOMER_BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';
import type { CustomerBookingsListResponse } from './customers-bookings.types';
import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';

/**
 * Handles authenticated customer booking endpoints.
 *
 * Provides access to bookings belonging to the authenticated customer.
 */
@ApiTags('Customer Bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
    path: '',
    version: '1',
})
export class CustomersBookingsController {
    constructor(
        private readonly customersBookingsService: CustomersBookingsService,
    ) {}

    /**
     * Retrieves all bookings belonging to the authenticated customer.
     *
     * @param user Authenticated user.
     * @returns The customer's bookings.
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get my bookings',
        description:
            'Retrieves all bookings associated with the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_BOOKING_RESPONSE_MESSAGES.CUSTOMER_BOOKINGS_RETRIEVED_SUCCESSFULLY,
        type: GetCustomerBookingsResponseDto,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyBookings(
        @CurrentUser() user: AuthenticatedUser,
    ): Promise<CustomerBookingsListResponse> {
        const bookings = await this.customersBookingsService.findByUserId(
            user.userId,
        );

        return {
            success: true,
            message:
                CUSTOMER_BOOKING_RESPONSE_MESSAGES.CUSTOMER_BOOKINGS_RETRIEVED_SUCCESSFULLY,
            data: bookings,
        };
    }
}
