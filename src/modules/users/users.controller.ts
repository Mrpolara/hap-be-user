import { apiSuccess } from '@/common/http/api-envelope';
import { CreateUserUploadRequestDto } from './dto/request/create-user-upload.request.dto';
import { CreateUserUploadResponseDto } from './dto/response/create-user-upload.response.dto';
import { DeleteAccountResponseDto } from './dto/response/delete-account.response.dto';
import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Patch,
    Post,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { UsersService } from './users.service';
import { UpdateUserProfileRequestDto } from './dto/request/update-user-profile.request.dto';
import { UserProfileResponseDto } from './dto/response/user-profile.response.dto';
import { USER_RESPONSE_MESSAGES } from './response-messages.constants';
/*
 * Authenticated profile and signed uploads under /api/v1/users/me.
 * Default-deny JWT. Handlers pass only the authenticated user id into the service.
 */
@ApiTags('Users')
@ApiBearerAuth()
@Controller({ path: 'users/me', version: '1' })
export class UsersController {
    constructor(private readonly usersService: UsersService) {}
    @Post('uploads')
    @ApiCreatedResponse({ type: CreateUserUploadResponseDto })
    async createUpload(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: CreateUserUploadRequestDto,
    ): Promise<CreateUserUploadResponseDto> {
        return apiSuccess(
            USER_RESPONSE_MESSAGES.UPLOAD_CREATED,
            await this.usersService.issueUpload(
                actor.userId,
                body.purpose,
                body.contentType,
            ),
        );
    }
    @Get()
    @ApiOkResponse({ type: UserProfileResponseDto })
    async getProfile(
        @CurrentUser() actor: AuthenticatedUser,
    ): Promise<UserProfileResponseDto> {
        return apiSuccess(
            USER_RESPONSE_MESSAGES.PROFILE_RETRIEVED,
            await this.usersService.getProfile(actor.userId),
        );
    }
    @Patch()
    @ApiOkResponse({ type: UserProfileResponseDto })
    async updateProfile(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: UpdateUserProfileRequestDto,
    ): Promise<UserProfileResponseDto> {
        return apiSuccess(
            USER_RESPONSE_MESSAGES.PROFILE_UPDATED,
            await this.usersService.updateProfile(actor.userId, body),
        );
    }

    /*
     * Closes the caller's account. The service sets deleted_at and revokes
     * sessions. The response is the closure time, not the stored user row.
     */
    @Delete()
    @HttpCode(HttpStatus.OK)
    @ApiOkResponse({ type: DeleteAccountResponseDto })
    async deleteAccount(@CurrentUser() actor: AuthenticatedUser) {
        return apiSuccess(
            USER_RESPONSE_MESSAGES.ACCOUNT_DELETED,
            await this.usersService.deleteAccount(actor.userId),
        );
    }
}
