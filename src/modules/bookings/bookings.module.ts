import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { AuthModule } from '@/modules/auth/auth.module';

import { BookingsController } from './bookings.controller';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';
import { OwnersBookingsController } from './owners-bookings.controller';

/*
 * Booking requests, owner decisions, and the customer alias's shared service.
 * Create, approve, reject, and cancel each run in one service transaction.
 * Payment capture is not part of this module.
 */
@Module({
    imports: [DatabaseModule, AuthModule],
    controllers: [BookingsController, OwnersBookingsController],
    providers: [BookingsRepository, BookingsService],
    exports: [BookingsRepository, BookingsService],
})
export class BookingsModule {}
