/*
 * Location catalog. Lists come from country-state-city. Resolve stores the
 * selected city so owner vehicle create can keep using cities.id.
 */
import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { AuthModule } from '@/modules/auth/auth.module';

import { LocationCatalog } from './location-catalog';
import { LocationsController } from './locations.controller';
import { LocationsRepository } from './locations.repository';
import { LocationsService } from './locations.service';

@Module({
    imports: [DatabaseModule, AuthModule],
    controllers: [LocationsController],
    providers: [LocationCatalog, LocationsRepository, LocationsService],
})
export class LocationsModule {}
