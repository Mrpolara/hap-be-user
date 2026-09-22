// src/modules/customers/customers-bookings/customers-bookings.module.ts

import { Module } from '@nestjs/common';

import { CustomersRepository } from '@/modules/customers/customers.repository';

import { CustomersBookingsRepository } from './customers-bookings.repository';
import { CustomersBookingsService } from './customers-bookings.service';
import { DatabaseModule } from '@/database/database.module';
import { CustomersBookingsController } from './customers-bookings.controller';

@Module({
    imports: [DatabaseModule],
    providers: [
        CustomersRepository,
        CustomersBookingsRepository,
        CustomersBookingsService,
    ],
    controllers: [CustomersBookingsController],
    exports: [CustomersBookingsService],
})
export class CustomersBookingsModule {}
