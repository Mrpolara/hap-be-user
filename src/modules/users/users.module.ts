import { FirebaseModule } from '@/integrations/firebase/firebase.module';
// src/modules/users/users.module.ts

import { UsersController } from './users.controller';
import { UsersAddressesModule } from './users-addresses/users-addresses.module';
import { UsersDocumentsModule } from './users-documents/users-documents.module';
import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

/**
 * Provides user management functionality.
 *
 * Registers the user repositories and service and exposes UsersService
 * for use by other application modules.
 */
@Module({
    imports: [
        FirebaseModule,
        DatabaseModule,
        UsersAddressesModule,
        UsersDocumentsModule,
    ],
    controllers: [UsersController],
    providers: [UsersRepository, UsersService],
    exports: [UsersService],
})
export class UsersModule {}
