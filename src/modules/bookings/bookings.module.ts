import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { PaymentsModule } from '@/modules/payments/payments.module';

import { BookingsController } from './bookings.controller';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';
import { OwnersBookingsController } from './owners-bookings.controller';

/*
 * Booking requests, owner decisions, check-in, completion, and the customer
 * alias's shared service. Paid cancellation delegates to the payments module.
 * Capture and refunds are not implemented here.
 */
@Module({
    imports: [DatabaseModule, AuthModule, PaymentsModule],
    controllers: [BookingsController, OwnersBookingsController],
    providers: [BookingsRepository, BookingsService],
    exports: [BookingsRepository, BookingsService],
})
export class BookingsModule {}
