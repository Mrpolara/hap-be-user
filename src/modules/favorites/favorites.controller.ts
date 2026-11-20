import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Delete,
    Get,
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

import { AddFavoriteRequestDto } from './dto/add-favorite.request.dto';
import {
    FavoriteCreatedResponseDto,
    FavoriteListOkResponseDto,
    FavoriteRemovedResponseDto,
} from './dto/favorite-swagger.response.dto';
import { FavoritesService } from './favorites.service';
import { FAVORITE_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Authenticated favorites under /api/v1/favorites.
 * Default-deny JWT. Every row is scoped to CurrentUser.userId.
 */
@ApiTags('Favorites')
@ApiBearerAuth()
@Controller({ path: 'favorites', version: '1' })
export class FavoritesController {
    constructor(private readonly favorites: FavoritesService) {}

    @Get()
    @ApiOkResponse({ type: FavoriteListOkResponseDto })
    async list(@CurrentUser() actor: AuthenticatedUser) {
        return apiSuccess(
            FAVORITE_RESPONSE_MESSAGES.LIST,
            await this.favorites.list(actor.userId),
        );
    }

    @Post()
    @HttpCode(201)
    @ApiCreatedResponse({ type: FavoriteCreatedResponseDto })
    async add(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: AddFavoriteRequestDto,
    ) {
        return apiSuccess(
            FAVORITE_RESPONSE_MESSAGES.ADDED,
            await this.favorites.add(actor.userId, body.vehicleId),
        );
    }

    @Delete(':vehicleId')
    @HttpCode(200)
    @ApiOkResponse({ type: FavoriteRemovedResponseDto })
    async remove(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('vehicleId', new ParseUUIDPipe()) vehicleId: string,
    ) {
        return apiSuccess(
            FAVORITE_RESPONSE_MESSAGES.REMOVED,
            await this.favorites.remove(actor.userId, vehicleId),
        );
    }
}
