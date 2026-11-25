import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Patch,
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

import { CreateReviewRequestDto } from './dto/create-review.request.dto';
import {
    ReviewCreatedResponseDto,
    ReviewUpdatedResponseDto,
} from './dto/review-swagger.response.dto';
import { UpdateReviewRequestDto } from './dto/update-review.request.dto';
import { ReviewsService } from './reviews.service';
import { REVIEW_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Customer reviews under /api/v1/bookings/:bookingId/review.
 * Default-deny JWT. Create and edit only; there is no customer delete route.
 */
@ApiTags('Reviews')
@ApiBearerAuth()
@Controller({ path: 'bookings', version: '1' })
export class BookingReviewsController {
    constructor(private readonly reviews: ReviewsService) {}

    @Post(':bookingId/review')
    @HttpCode(201)
    @ApiCreatedResponse({ type: ReviewCreatedResponseDto })
    async create(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
        @Body() body: CreateReviewRequestDto,
    ) {
        return apiSuccess(
            REVIEW_RESPONSE_MESSAGES.CREATED,
            await this.reviews.create(actor.userId, bookingId, body),
        );
    }

    @Patch(':bookingId/review')
    @HttpCode(200)
    @ApiOkResponse({ type: ReviewUpdatedResponseDto })
    async update(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
        @Body() body: UpdateReviewRequestDto,
    ) {
        return apiSuccess(
            REVIEW_RESPONSE_MESSAGES.UPDATED,
            await this.reviews.update(actor.userId, bookingId, body),
        );
    }
}
