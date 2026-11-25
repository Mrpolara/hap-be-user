import { apiSuccess } from '@/common/http/api-envelope';
import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { CustomersBookingsService } from './customers-bookings.service';
import { CUSTOMER_BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Legacy customer booking list. The canonical list is /api/v1/bookings.
 * Default-deny JWT. The payload is the shared booking view, including
 * startAt, endAt, and the vehicle summary.
 */
@ApiTags('Customer Bookings')
@ApiBearerAuth()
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
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyBookings(@CurrentUser() user: AuthenticatedUser) {
        return apiSuccess(
            CUSTOMER_BOOKING_RESPONSE_MESSAGES.CUSTOMER_BOOKINGS_RETRIEVED_SUCCESSFULLY,
            await this.customersBookingsService.findByUserId(user.userId),
        );
    }
}
