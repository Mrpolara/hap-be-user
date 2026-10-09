// src/modules/customers/customers-addresses/customers-addresses.module.ts

import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { CustomersRepository } from '@/modules/customers/customers.repository';

import { CustomersAddressesController } from './customers-addresses.controller';
import { CustomersAddressesRepository } from './customers-addresses.repository';
import { CustomersAddressesService } from './customers-addresses.service';

/**
 * Provides the customer addresses feature.
 *
 * Registers the controller, service, and repository required to
 * manage addresses belonging to customer profiles.
 */
@Module({
    imports: [DatabaseModule],
    providers: [
        CustomersRepository,
        CustomersAddressesRepository,
        CustomersAddressesService,
    ],
    controllers: [CustomersAddressesController],
    exports: [CustomersAddressesService],
})
export class CustomersAddressesModule {}
