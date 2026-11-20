import { apiSuccess } from '@/common/http/api-envelope';
import {
    Controller,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { ReviewHiddenResponseDto } from './dto/review-swagger.response.dto';
import { ReviewsService } from './reviews.service';
import { REVIEW_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Admin review hide under /api/v1/admin/reviews/:id/hide.
 * Default-deny JWT. Only platform_admin and sub_admin, loaded from the
 * database, may hide. This does not delete the row.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin', 'sub_admin')
@Controller({ path: 'admin/reviews', version: '1' })
export class AdminReviewsController {
    constructor(private readonly reviews: ReviewsService) {}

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
