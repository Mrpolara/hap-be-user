import { Module } from '@nestjs/common';

import { BookingsModule } from '@/modules/bookings/bookings.module';

import { CustomersBookingsController } from './customers-bookings.controller';
import { CustomersBookingsService } from './customers-bookings.service';

/*
 * Legacy list alias at /api/v1/customers/bookings.
 * It calls BookingsService and returns the same booking view as /api/v1/bookings.
 */
@Module({
    imports: [BookingsModule],
    providers: [CustomersBookingsService],
    controllers: [CustomersBookingsController],
})
export class CustomersBookingsModule {}
