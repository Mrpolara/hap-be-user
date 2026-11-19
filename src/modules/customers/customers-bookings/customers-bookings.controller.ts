// src/modules/customers/customers-bookings/customers-bookings.controller.ts

import { apiSuccess } from '@/common/http/api-envelope';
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

/*
 * Legacy customer booking list. The canonical list is /api/v1/bookings.
 * Default-deny JWT, repeated here with JwtAuthGuard. Rows are scoped to the caller.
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

        return apiSuccess(
            CUSTOMER_BOOKING_RESPONSE_MESSAGES.CUSTOMER_BOOKINGS_RETRIEVED_SUCCESSFULLY,
            bookings,
        );
    }
}
