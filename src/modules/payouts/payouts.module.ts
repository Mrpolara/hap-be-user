import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { PayoutsRepository } from './payouts.repository';
import { PayoutsService } from './payouts.service';

/*
 * Owner payout job. There is no HTTP controller. Deposit release and dispute
 * writes stay in their own modules and share the disputes and bookings tables.
 */
@Module({
    imports: [DatabaseModule],
    providers: [PayoutsRepository, PayoutsService],
    exports: [PayoutsService],
})
export class PayoutsModule {}
