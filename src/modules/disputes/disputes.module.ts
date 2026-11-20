import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { AuthModule } from '@/modules/auth/auth.module';

import { AdminDisputesController } from './admin-disputes.controller';
import { DisputesRepository } from './disputes.repository';
import { DisputesService } from './disputes.service';
import { OwnersDisputesController } from './owners-disputes.controller';

/*
 * Dispute open and resolve. Payout creation stays in the payouts module.
 * Deposit release stays in the payments module and reads the same disputes
 * table. This module does not import either of them.
 */
@Module({
    imports: [DatabaseModule, AuthModule],
    controllers: [OwnersDisputesController, AdminDisputesController],
    providers: [DisputesRepository, DisputesService],
})
export class DisputesModule {}
