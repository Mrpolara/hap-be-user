import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    Headers,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiTags,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { BookingsService } from './bookings.service';
import { CancelBookingRequestDto } from './dto/cancel-booking.request.dto';
import { CreateBookingRequestDto } from './dto/create-booking.request.dto';
import {
    BookingListOkResponseDto,
    BookingOkResponseDto,
} from './dto/response/booking-swagger.response.dto';
import { BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Customer booking create, list, get, and unpaid cancel under /api/v1/bookings.
 * Default-deny JWT. The service scopes every row to the authenticated user.
 * Create leaves the booking unpaid in pending_owner_approval.
 */
@ApiTags('Bookings')
@ApiBearerAuth()
@Controller({ path: 'bookings', version: '1' })
export class BookingsController {
    constructor(private readonly bookingsService: BookingsService) {}

    @Post()
    @HttpCode(201)
    @ApiCreatedResponse({ type: BookingOkResponseDto })
    async create(
        @CurrentUser() actor: AuthenticatedUser,
        @Headers('idempotency-key') idempotencyKey: string | undefined,
        @Body() body: CreateBookingRequestDto,
    ) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.CREATED,
            await this.bookingsService.create(
                actor.userId,
                idempotencyKey,
                body,
            ),
        );
    }

    @Get()
    @ApiOkResponse({ type: BookingListOkResponseDto })
    async list(@CurrentUser() actor: AuthenticatedUser) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.LIST,
            await this.bookingsService.list(actor.userId),
        );
    }

    @Get(':id')
    @ApiOkResponse({ type: BookingOkResponseDto })
    async get(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
    ) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.ONE,
            await this.bookingsService.findOne(actor.userId, id),
        );
    }

    /*
     * Unpaid cancel is free. Confirmed before start refunds through the
     * payment service. active and later statuses are rejected.
     */
    @Post(':id/cancel')
    @HttpCode(200)
    @ApiOkResponse({ type: BookingOkResponseDto })
    async cancel(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Body() body: CancelBookingRequestDto,
    ) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.CANCELLED,
            await this.bookingsService.cancel(actor.userId, id, body),
        );
    }

    /*
     * Check-in after the trip start. The service sets picked_up_at so the
     * no-show job will not take the booking.
     */
    @Post(':id/check-in')
    @HttpCode(200)
    @ApiOkResponse({ type: BookingOkResponseDto })
    async checkIn(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
    ) {
        return apiSuccess(
            BOOKING_RESPONSE_MESSAGES.CHECKED_IN,
            await this.bookingsService.checkIn(actor.userId, id),
        );
    }
}
