/*
 * Customer favorites write APIs. Discovery continues to join favorites for
 * isFavorite without calling this module.
 */
import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { AuthModule } from '@/modules/auth/auth.module';

import { FavoritesController } from './favorites.controller';
import { FavoritesRepository } from './favorites.repository';
import { FavoritesService } from './favorites.service';

@Module({
    imports: [DatabaseModule, AuthModule],
    controllers: [FavoritesController],
    providers: [FavoritesRepository, FavoritesService],
})
export class FavoritesModule {}
