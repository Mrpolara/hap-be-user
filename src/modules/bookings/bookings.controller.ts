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
import { CreateBookingRequestDto } from './dto/create-booking.request.dto';
import { BookingsService } from './bookings.service';

/*
 * Customer booking create, list, and get under /api/v1/bookings.
 * Default-deny JWT. The service scopes every row to the authenticated user.
 */
@ApiTags('Bookings')
@ApiBearerAuth()
@Controller({ path: 'bookings', version: '1' })
export class BookingsController {
    constructor(private readonly bookingsService: BookingsService) {}

    @Post()
    @HttpCode(201)
    @ApiCreatedResponse()
    async create(
        @CurrentUser() actor: AuthenticatedUser,
        @Headers('idempotency-key') idempotencyKey: string | undefined,
        @Body() body: CreateBookingRequestDto,
    ) {
        return apiSuccess(
            'Booking created successfully',
            await this.bookingsService.create(
                actor.userId,
                idempotencyKey,
                body,
            ),
        );
    }

    @Get()
    @ApiOkResponse()
    async list(@CurrentUser() actor: AuthenticatedUser) {
        return apiSuccess(
            'Bookings retrieved successfully',
            await this.bookingsService.list(actor.userId),
        );
    }

    @Get(':id')
    @ApiOkResponse()
    async get(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
    ) {
        return apiSuccess(
            'Booking retrieved successfully',
            await this.bookingsService.findOne(actor.userId, id),
        );
    }
}
