// src/modules/users/users-addresses/users-addresses.module.ts

import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { UsersAddressesController } from './users-addresses.controller';
import { UsersAddressesRepository } from './users-addresses.repository';
import { UsersAddressesService } from './users-addresses.service';

/**
 * Provides the user addresses feature.
 *
 * Registers the controller, service, and repository required to
 * manage addresses belonging to user profiles.
 */
@Module({
    imports: [DatabaseModule],
    providers: [UsersAddressesRepository, UsersAddressesService],
    controllers: [UsersAddressesController],
    exports: [UsersAddressesService],
})
export class UsersAddressesModule {}
