import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { UsersAddressesController } from './users-addresses.controller';
import { UsersAddressesRepository } from './users-addresses.repository';
import { UsersAddressesService } from './users-addresses.service';

/*
 * Authenticated addresses under /api/v1/users/me/addresses.
 * The service owns the default-address transaction.
 */
@Module({
    imports: [DatabaseModule],
    providers: [UsersAddressesRepository, UsersAddressesService],
    controllers: [UsersAddressesController],
    exports: [UsersAddressesService],
})
export class UsersAddressesModule {}
