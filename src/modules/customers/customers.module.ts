import { Module } from '@nestjs/common';
import { CustomersBookingsModule } from './customers-bookings/customers-bookings.module';
@Module({ imports: [CustomersBookingsModule] })
export class CustomersModule {}
