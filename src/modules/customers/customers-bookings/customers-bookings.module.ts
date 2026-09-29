// src/modules/customers/customers-bookings/customers-bookings.module.ts

import { Module } from '@nestjs/common';

import { CustomersRepository } from '@/modules/customers/customers.repository';
import { DatabaseModule } from '@/database/database.module';

import { CustomersBookingsController } from './customers-bookings.controller';
import { CustomersBookingsRepository } from './customers-bookings.repository';
import { CustomersBookingsService } from './customers-bookings.service';

/**
 * Provides the customer bookings feature.
 *
 * Registers the controller, service, and repository required to
 * retrieve bookings belonging to customer profiles.
 */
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
