/*
 * Payment provider port. Booking and payment services depend on this shape.
 * Razorpay response objects stay inside the Razorpay adapter.
 */
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export type PaymentOrderRequest = {
    amountPaise: bigint;
    currency: 'INR';
    receipt: string;
};

export type PaymentOrderResult = {
    providerOrderId: string;
    amountPaise: bigint;
    currency: 'INR';
};

export type PaymentRefundRequest = {
    providerPaymentId: string;
    amountPaise: bigint;
    receipt: string;
};

export type PaymentRefundResult = {
    providerRefundId: string;
    amountPaise: bigint;
};

export type PaymentCaptureRequest = {
    providerPaymentId: string;
    amountPaise: bigint;
    currency: 'INR';
};

export interface PaymentProviderPort {
    createOrder(input: PaymentOrderRequest): Promise<PaymentOrderResult>;
    refund(input: PaymentRefundRequest): Promise<PaymentRefundResult>;
    capture(input: PaymentCaptureRequest): Promise<void>;
}
