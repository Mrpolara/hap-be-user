// src/modules/users/users.module.ts

import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { UserAuthIdentityRepository } from './user-auth-identity.repository';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

/**
 * Provides user management functionality.
 *
 * Registers the user repositories and service and exposes UsersService
 * for use by other application modules.
 */
@Module({
    imports: [DatabaseModule],
    providers: [UserAuthIdentityRepository, UsersRepository, UsersService],
    exports: [UsersService],
})
export class UsersModule {}
