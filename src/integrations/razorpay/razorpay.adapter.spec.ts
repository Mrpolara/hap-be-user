import { ConfigService } from '@nestjs/config';

import { IntegrationFailureException } from '@/common/exceptions/domain.exception';

import { RazorpayPaymentProvider } from './razorpay.adapter';

function fetchTarget(input: unknown): string {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.toString();
    if (input instanceof Request) return input.url;
    return '';
}

function fetchPayload(body: unknown): string {
    return typeof body === 'string' ? body : '{}';
}

describe('RazorpayPaymentProvider', () => {
    const provider = new RazorpayPaymentProvider(
        new ConfigService({
            RAZORPAY_KEY_ID: 'rzp_test_phase5key',
            RAZORPAY_KEY_SECRET: 'phase5-key-secret',
        }),
    );

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('posts the server paise amount and does not put the secret in a failure', async () => {
        const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(
                JSON.stringify({
                    id: 'order_test',
                    amount: 73600,
                    currency: 'INR',
                }),
                { status: 200 },
            ),
        );
        await expect(
            provider.createOrder({
                amountPaise: 73_600n,
                currency: 'INR',
                receipt: 'payment-1',
            }),
        ).resolves.toEqual({
            providerOrderId: 'order_test',
            amountPaise: 73_600n,
            currency: 'INR',
        });
        const [url, init] = fetchMock.mock.calls[0];
        expect(fetchTarget(url)).toBe('https://api.razorpay.com/v1/orders');
        const headers = new Headers(init?.headers);
        expect(headers.get('authorization')).toMatch(/^Basic /);
        expect(JSON.parse(fetchPayload(init?.body))).toEqual({
            amount: 73600,
            currency: 'INR',
            receipt: 'payment-1',
        });
        fetchMock.mockResolvedValue(
            new Response('phase5-key-secret', { status: 500 }),
        );
        await expect(
            provider.createOrder({
                amountPaise: 1n,
                currency: 'INR',
                receipt: 'payment-2',
            }),
        ).rejects.toMatchObject({
            message: 'Payment provider request failed',
        });
        try {
            await provider.refund({
                providerPaymentId: 'pay_test',
                amountPaise: 1n,
                receipt: 'refund-1',
            });
        } catch (error) {
            expect(error).toBeInstanceOf(IntegrationFailureException);
            expect((error as Error).message).not.toContain('phase5-key-secret');
        }
    });
});
