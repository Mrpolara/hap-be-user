// src/modules/customers/customers-addresses/customers-addresses.module.ts

import { Module } from '@nestjs/common';

import { CustomersRepository } from '../customers.repository';

import { CustomersAddressesRepository } from './customers-addresses.repository';
import { CustomersAddressesService } from './customers-addresses.service';
import { DatabaseModule } from '@/database/database.module';
import { CustomersAddressesController } from './customers-addresses.controller';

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
