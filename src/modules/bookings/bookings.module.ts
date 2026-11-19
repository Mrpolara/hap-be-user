import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { DatabaseModule } from '@/database/database.module';
import { BookingsController } from './bookings.controller';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';

@Module({
    imports: [DatabaseModule, AuthModule],
    controllers: [BookingsController],
    providers: [BookingsRepository, BookingsService],
})
export class BookingsModule {}
