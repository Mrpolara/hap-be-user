import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { DisputesService } from './disputes.service';
import { DisputeOpenedResponseDto } from './dto/dispute-swagger.response.dto';
import { OpenDisputeRequestDto } from './dto/open-dispute.request.dto';
import { DISPUTE_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Owner dispute open under /api/v1/owners/bookings/:id/disputes.
 * Default-deny JWT plus the owner role loaded from the database.
 * A customer token is rejected here. The service checks ownership, completion,
 * and the dispute window.
 */
@ApiTags('Owners')
@ApiBearerAuth()
@Roles('owner')
@Controller({ path: 'owners/bookings', version: '1' })
export class OwnersDisputesController {
    constructor(private readonly disputes: DisputesService) {}

    @Post(':id/disputes')
    @HttpCode(201)
    @ApiCreatedResponse({ type: DisputeOpenedResponseDto })
    async open(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Body() body: OpenDisputeRequestDto,
    ) {
        return apiSuccess(
            DISPUTE_RESPONSE_MESSAGES.OPENED,
            await this.disputes.open(actor.userId, id, body),
        );
    }
}
