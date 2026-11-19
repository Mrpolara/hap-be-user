import { Module } from '@nestjs/common';

import { CustomersBookingsModule } from './customers-bookings/customers-bookings.module';

/*
 * Customer route group. Booking reads are an alias of the bookings module.
 */
@Module({ imports: [CustomersBookingsModule] })
export class CustomersModule {}
