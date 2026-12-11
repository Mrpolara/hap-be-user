import { apiSuccess } from '@/common/http/api-envelope';
import {
    Controller,
    Get,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import { ListAdminReviewsQueryDto } from '@/modules/admin/dto/list-admin-reviews.query.dto';

import { ReviewHiddenResponseDto } from './dto/review-swagger.response.dto';
import { ReviewsService } from './reviews.service';
import { REVIEW_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Admin reviews under /api/v1/admin/reviews.
 * Default-deny JWT. platform_admin and sub_admin may list and hide.
 * Hide soft-sets hidden_at; it does not delete the row.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin', 'sub_admin')
@Controller({ path: 'admin/reviews', version: '1' })
export class AdminReviewsController {
    constructor(private readonly reviews: ReviewsService) {}

    /*
     * Review moderation inbox with search, sort whitelist, filters, pagination.
     */
    @Get()
    @ApiOkResponse()
    async list(@Query() query: ListAdminReviewsQueryDto) {
        return apiSuccess(
            'Reviews retrieved successfully',
            await this.reviews.listForAdmin(query),
        );
    }

    @Post(':id/hide')
    @HttpCode(200)
    @ApiOkResponse({ type: ReviewHiddenResponseDto })
    async hide(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
    ) {
        return apiSuccess(
            REVIEW_RESPONSE_MESSAGES.HIDDEN,
            await this.reviews.hide(actor.userId, id),
        );
    }
}
