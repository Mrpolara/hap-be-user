/*
 * Customer booking reviews and admin soft-hide. Discovery aggregates visible
 * completed reviews separately and does not import this module.
 */
import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { AuthModule } from '@/modules/auth/auth.module';

import { AdminReviewsController } from './admin-reviews.controller';
import { BookingReviewsController } from './booking-reviews.controller';
import { ReviewsRepository } from './reviews.repository';
import { ReviewsService } from './reviews.service';

@Module({
    imports: [DatabaseModule, AuthModule],
    controllers: [BookingReviewsController, AdminReviewsController],
    providers: [ReviewsRepository, ReviewsService],
})
export class ReviewsModule {}
