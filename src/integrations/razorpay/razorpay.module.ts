import { Module } from '@nestjs/common';

import { PAYMENT_PROVIDER } from './payment-provider.port';
import { RazorpayPaymentProvider } from './razorpay.adapter';

/*
 * Binds the Razorpay adapter to the payment port. Feature services inject
 * the port token and do not construct Razorpay clients.
 */
@Module({
    providers: [
        RazorpayPaymentProvider,
        { provide: PAYMENT_PROVIDER, useExisting: RazorpayPaymentProvider },
    ],
    exports: [PAYMENT_PROVIDER],
})
export class RazorpayModule {}
