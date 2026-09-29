// src/modules/customers/customers.module.ts

import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { UsersModule } from '@/modules/users/users.module';

import { CustomersAddressesModule } from './customers-addresses/customers-addresses.module';
import { CustomersBookingsModule } from './customers-bookings/customers-bookings.module';
import { CustomersDocumentsModule } from './customers-documents/customers-documents.module';
import { CustomersController } from './customers.controller';
import { CustomersRepository } from './customers.repository';
import { CustomersService } from './customers.service';

/**
 * Provides the customer feature and its related submodules.
 *
 * Customer functionality is split into focused submodules such as
 * addresses, bookings, and documents so additional customer features
 * can be added independently as the application grows.
 */
@Module({
    imports: [
        DatabaseModule,
        UsersModule,
        CustomersDocumentsModule,
        CustomersAddressesModule,
        CustomersBookingsModule,
    ],
    controllers: [CustomersController],
    providers: [CustomersRepository, CustomersService],
    exports: [CustomersService, CustomersRepository],
})
export class CustomersModule {}
