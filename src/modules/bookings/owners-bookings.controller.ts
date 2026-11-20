import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { BookingsService } from './bookings.service';
import { CompleteBookingRequestDto } from './dto/complete-booking.request.dto';
import {
    BookingListOkResponseDto,
    BookingOkResponseDto,
} from './dto/response/booking-swagger.response.dto';
import { BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Owner booking decisions under /api/v1/owners/bookings.
 * Default-deny JWT plus the owner role loaded from the database.
 * Approve moves a request to pending_payment and does not capture money.
 * Complete records the return. It does not refund or pay the owner.
 */
@ApiTags('Owners')
@ApiBearerAuth()
@Roles('owner')
@Controller({ path: 'owners/bookings', version: '1' })
export class OwnersBookingsController {
    constructor(private readonly bookingsService: BookingsService) {}

    @Get()
    @ApiOkResponse({ type: BookingListOkResponseDto })
    async list(@CurrentUser() actor: AuthenticatedUser) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.OWNER_LIST,
            await this.bookingsService.listForOwner(actor.userId),
        );
    }

    @Post(':id/approve')
    @HttpCode(200)
    @ApiOkResponse({ type: BookingOkResponseDto })
    async approve(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
    ) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.APPROVED,
            await this.bookingsService.approve(actor.userId, id),
        );
    }

    @Post(':id/reject')
    @HttpCode(200)
    @ApiOkResponse({ type: BookingOkResponseDto })
    async reject(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
    ) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.REJECTED,
            await this.bookingsService.reject(actor.userId, id),
        );
    }

    /*
     * Completes an active trip. vehicleOk records acceptance for deposit
     * release. The body has no money fields.
     */
    @Post(':id/complete')
    @HttpCode(200)
    @ApiOkResponse({ type: BookingOkResponseDto })
    async complete(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Body() body: CompleteBookingRequestDto,
    ) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.COMPLETED,
            await this.bookingsService.complete(actor.userId, id, body),
        );
    }
}
