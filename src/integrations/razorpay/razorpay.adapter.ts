import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { IntegrationFailureException } from '@/common/exceptions/domain.exception';

import type {
    PaymentCaptureRequest,
    PaymentOrderRequest,
    PaymentOrderResult,
    PaymentProviderPort,
    PaymentRefundRequest,
    PaymentRefundResult,
} from './payment-provider.port';

/*
 * Razorpay HTTP adapter. The host is fixed so configuration cannot redirect
 * a charge. Key material is sent as Basic auth and is not included in errors.
 * Orders are created for the paise amount the caller already quoted.
 * Capture is used when Razorpay reports an authorized payment so confirmation
 * still waits for payment.captured.
 */
const RAZORPAY_HOST = 'https://api.razorpay.com';

@Injectable()
export class RazorpayPaymentProvider implements PaymentProviderPort {
    private readonly keyId: string;
    private readonly keySecret: string;

    constructor(config: ConfigService) {
        this.keyId = config.getOrThrow<string>('RAZORPAY_KEY_ID');
        this.keySecret = config.getOrThrow<string>('RAZORPAY_KEY_SECRET');
    }

    /*
     * Creates one order for the server paise amount. The receipt is our
     * payment row id. Razorpay dashboard auto-capture is assumed, and an
     * authorized webhook is captured explicitly by this adapter.
     */
    async createOrder(input: PaymentOrderRequest): Promise<PaymentOrderResult> {
        const body = await this.post('/v1/orders', {
            amount: this.paiseNumber(input.amountPaise),
            currency: input.currency,
            receipt: input.receipt,
        });
        const order = this.object(body);
        const id = order.id;
        const amount = order.amount;
        const currency = order.currency;
        if (typeof id !== 'string' || id.length === 0) {
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        if (typeof amount !== 'number' || !Number.isInteger(amount)) {
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        if (currency !== 'INR') {
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        return {
            providerOrderId: id,
            amountPaise: BigInt(amount),
            currency: 'INR',
        };
    }

    /*
     * Refunds one line of an already captured payment. The receipt is our
     * refund row id so a later lookup can be tied to that row.
     */
    async refund(input: PaymentRefundRequest): Promise<PaymentRefundResult> {
        const body = await this.post(
            `/v1/payments/${encodeURIComponent(input.providerPaymentId)}/refund`,
            {
                amount: this.paiseNumber(input.amountPaise),
                receipt: input.receipt,
            },
        );
        const refund = this.object(body);
        const id = refund.id;
        const amount = refund.amount;
        if (typeof id !== 'string' || id.length === 0) {
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        if (typeof amount !== 'number' || !Number.isInteger(amount)) {
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        return { providerRefundId: id, amountPaise: BigInt(amount) };
    }

    /*
     * Captures an authorized payment for the server amount. This does not
     * confirm a booking. The captured webhook is the confirmation.
     */
    async capture(input: PaymentCaptureRequest): Promise<void> {
        await this.post(
            `/v1/payments/${encodeURIComponent(input.providerPaymentId)}/capture`,
            {
                amount: this.paiseNumber(input.amountPaise),
                currency: input.currency,
            },
        );
    }

    private paiseNumber(amountPaise: bigint): number {
        if (amountPaise < 0n || amountPaise > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        return Number(amountPaise);
    }

    private object(value: unknown): Record<string, unknown> {
        if (!value || typeof value !== 'object') {
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        return value as Record<string, unknown>;
    }

    private async post(
        path: string,
        payload: Record<string, string | number>,
    ): Promise<unknown> {
        const token = Buffer.from(`${this.keyId}:${this.keySecret}`).toString(
            'base64',
        );
        let response: Response;
        try {
            response = await fetch(`${RAZORPAY_HOST}${path}`, {
                method: 'POST',
                headers: {
                    authorization: `Basic ${token}`,
                    'content-type': 'application/json',
                },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(10_000),
            });
        } catch (error) {
            throw new IntegrationFailureException(
                'Payment provider request failed',
                error,
            );
        }
        if (!response.ok) {
            await response.arrayBuffer().catch(() => undefined);
            throw new IntegrationFailureException(
                'Payment provider request failed',
            );
        }
        try {
            return (await response.json()) as unknown;
        } catch (error) {
            throw new IntegrationFailureException(
                'Payment provider request failed',
                error,
            );
        }
    }
}
