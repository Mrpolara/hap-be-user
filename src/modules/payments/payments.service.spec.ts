import { createHmac } from 'node:crypto';

import { ConfigService } from '@nestjs/config';

import {
    UnauthorizedError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { PaymentsService } from './payments.service';

const SECRET = 'phase5-webhook-secret';

function signed(body: unknown, secret = SECRET) {
    const raw = Buffer.from(JSON.stringify(body));
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    return { raw, signature };
}

describe('PaymentsService', () => {
    const tx = { tag: 'tx' };
    const database = {
        transaction: jest.fn((fn: (handle: unknown) => Promise<unknown>) =>
            fn(tx),
        ),
    };
    const repository = {
        findByOrderId: jest.fn(),
        lockBooking: jest.fn(),
        markCaptured: jest.fn(),
        confirmBooking: jest.fn(),
        depositReleaseIds: jest.fn(),
        lockDepositRelease: jest.fn(),
        lockPaymentForRefund: jest.fn(),
        findRefund: jest.fn(),
        insertRefund: jest.fn(),
        markRefundSucceeded: jest.fn(),
        markDepositReleased: jest.fn(),
        resolvedDepositWithheld: jest.fn(),
    };
    const provider = {
        createOrder: jest.fn(),
        refund: jest.fn(),
        capture: jest.fn(),
    };
    const config = new ConfigService({
        RAZORPAY_KEY_ID: 'rzp_test_phase5key',
        RAZORPAY_KEY_SECRET: 'phase5-key-secret',
        RAZORPAY_WEBHOOK_SECRET: SECRET,
    });
    let service: PaymentsService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (handle: unknown) => Promise<unknown>) => fn(tx),
        );
        service = new PaymentsService(
            database as never,
            repository as never,
            config,
            provider,
        );
    });

    it('rejects a bad signature before opening a transaction', async () => {
        const { raw } = signed({ event: 'payment.captured' });
        await expect(
            service.captureWebhook(raw, 'ab'.repeat(32)),
        ).rejects.toBeInstanceOf(UnauthorizedError);
        expect(database.transaction).not.toHaveBeenCalled();
        expect(repository.findByOrderId).not.toHaveBeenCalled();
    });

    it('does not capture when the webhook amount differs from the server total', async () => {
        repository.findByOrderId.mockResolvedValue({
            id: 'payment-1',
            bookingId: 'booking-1',
            amount: '736.00',
            status: 'pending',
            providerPaymentId: null,
            providerOrderId: 'order_1',
        });
        repository.lockBooking.mockResolvedValue({
            id: 'booking-1',
            status: 'pending_payment',
            totalAmount: '736.00',
            currency: 'INR',
            paymentDeadlineAt: new Date(Date.now() + 60_000),
        });
        const { raw, signature } = signed({
            event: 'payment.captured',
            payload: {
                payment: {
                    entity: {
                        id: 'pay_1',
                        order_id: 'order_1',
                        amount: 1,
                        currency: 'INR',
                    },
                },
            },
        });
        await expect(
            service.captureWebhook(raw, signature),
        ).rejects.toBeInstanceOf(ValidationError);
        expect(repository.markCaptured).not.toHaveBeenCalled();
        expect(repository.confirmBooking).not.toHaveBeenCalled();
    });

    it('treats a repeated capture of the same provider payment as a no-op', async () => {
        repository.findByOrderId.mockResolvedValue({
            id: 'payment-1',
            bookingId: 'booking-1',
            amount: '736.00',
            status: 'succeeded',
            providerPaymentId: 'pay_1',
            providerOrderId: 'order_1',
        });
        repository.lockBooking.mockResolvedValue({
            id: 'booking-1',
            status: 'confirmed',
            totalAmount: '736.00',
        });
        const { raw, signature } = signed({
            event: 'payment.captured',
            payload: {
                payment: {
                    entity: {
                        id: 'pay_1',
                        order_id: 'order_1',
                        amount: 73600,
                        currency: 'INR',
                    },
                },
            },
        });
        await expect(service.captureWebhook(raw, signature)).resolves.toEqual({
            status: 'confirmed',
            bookingId: 'booking-1',
        });
        expect(repository.markCaptured).not.toHaveBeenCalled();
        expect(repository.confirmBooking).not.toHaveBeenCalled();
    });

    it('releases the full deposit and does not refund rental', async () => {
        repository.depositReleaseIds.mockResolvedValue(['booking-1']);
        repository.lockDepositRelease.mockResolvedValue({
            id: 'booking-1',
            status: 'completed',
            depositAmount: '500.00',
            vehicleId: 'vehicle-1',
        });
        repository.lockPaymentForRefund.mockResolvedValue({
            id: 'payment-1',
            providerPaymentId: 'pay_1',
            status: 'succeeded',
            amount: '736.00',
        });
        repository.findRefund.mockResolvedValue(undefined);
        repository.insertRefund.mockResolvedValue({
            id: 'refund-1',
            amount: '500.00',
            status: 'pending',
        });
        repository.markRefundSucceeded.mockResolvedValue({ id: 'refund-1' });
        repository.resolvedDepositWithheld.mockResolvedValue(null);
        repository.markDepositReleased.mockResolvedValue({ id: 'booking-1' });
        provider.refund.mockResolvedValue({
            providerRefundId: 'rfnd_1',
            amountPaise: 50_000n,
        });
        await expect(service.releaseDeposits()).resolves.toEqual(['booking-1']);
        expect(provider.refund).toHaveBeenCalledTimes(1);
        expect(provider.refund).toHaveBeenCalledWith({
            providerPaymentId: 'pay_1',
            amountPaise: 50_000n,
            receipt: 'refund-1',
        });
        expect(repository.insertRefund).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'deposit', amount: '500.00' }),
            tx,
        );
    });

    it('refunds only the deposit remainder after a resolved withhold', async () => {
        repository.depositReleaseIds.mockResolvedValue(['booking-1']);
        repository.lockDepositRelease.mockResolvedValue({
            id: 'booking-1',
            status: 'completed',
            depositAmount: '500.00',
        });
        repository.resolvedDepositWithheld.mockResolvedValue('200.00');
        repository.lockPaymentForRefund.mockResolvedValue({
            id: 'payment-1',
            providerPaymentId: 'pay_1',
            status: 'succeeded',
        });
        repository.findRefund.mockResolvedValue(undefined);
        repository.insertRefund.mockResolvedValue({ id: 'refund-1' });
        repository.markRefundSucceeded.mockResolvedValue({ id: 'refund-1' });
        repository.markDepositReleased.mockResolvedValue({ id: 'booking-1' });
        provider.refund.mockImplementation(
            (input: { amountPaise: bigint }) => ({
                providerRefundId: 'rfnd_part',
                amountPaise: input.amountPaise,
            }),
        );
        await expect(service.releaseDeposits()).resolves.toEqual(['booking-1']);
        expect(provider.refund).toHaveBeenCalledWith({
            providerPaymentId: 'pay_1',
            amountPaise: 30_000n,
            receipt: 'refund-1',
        });
        expect(repository.insertRefund).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'deposit', amount: '300.00' }),
            tx,
        );
    });

    it('marks the deposit released without a refund when the withhold is the full deposit', async () => {
        repository.depositReleaseIds.mockResolvedValue(['booking-1']);
        repository.lockDepositRelease.mockResolvedValue({
            id: 'booking-1',
            status: 'completed',
            depositAmount: '500.00',
        });
        repository.resolvedDepositWithheld.mockResolvedValue('500.00');
        repository.markDepositReleased.mockResolvedValue({ id: 'booking-1' });
        await expect(service.releaseDeposits()).resolves.toEqual(['booking-1']);
        expect(provider.refund).not.toHaveBeenCalled();
        expect(repository.insertRefund).not.toHaveBeenCalled();
        expect(repository.markDepositReleased).toHaveBeenCalledWith(
            'booking-1',
            tx,
        );
    });
});
