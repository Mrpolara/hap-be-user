import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { RazorpayModule } from '@/integrations/razorpay/razorpay.module';
import { AuthModule } from '@/modules/auth/auth.module';

import { BookingPaymentsController } from './booking-payments.controller';
import { PaymentsWebhookController } from './payments-webhook.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';

/*
 * Razorpay order create, webhook capture, paid cancellation refunds, and
 * deposit release. Booking state transitions that do not move money stay in
 * the bookings module. This module does not import it.
 */
@Module({
    imports: [DatabaseModule, AuthModule, RazorpayModule],
    controllers: [BookingPaymentsController, PaymentsWebhookController],
    providers: [PaymentsRepository, PaymentsService],
    exports: [PaymentsService],
})
export class PaymentsModule {}
