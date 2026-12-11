import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
    ConflictError,
    DomainException,
    IntegrationFailureException,
    NotFoundError,
    PersistenceInvariantException,
    UnauthorizedError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { fromPaise, toPaise } from '@/common/money/paise';
import { depositReleasePaise } from '@/common/money/payout';
import { cancellationRefund } from '@/common/money/refund';
import { postgresUniqueViolation } from '@/common/persistence/postgres-error';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { Booking, Payment } from '@/database/types';
import {
    PAYMENT_PROVIDER,
    type PaymentProviderPort,
} from '@/integrations/razorpay/payment-provider.port';
import { readRazorpayPaymentEvent } from '@/integrations/razorpay/razorpay-event';
import type { RazorpayPaymentEvent } from '@/integrations/razorpay/razorpay-event';
import { verifyRazorpaySignature } from '@/integrations/razorpay/razorpay-signature';
import {
    toBookingView,
    type BookingView,
} from '@/modules/bookings/booking.mapper';

import { CreatePaymentOrderRequestDto } from './dto/create-payment-order.request.dto';
import { PaymentsRepository, type RefundKind } from './payments.repository';

export type PaymentOrderView = {
    bookingId: string;
    paymentId: string;
    orderId: string;
    amount: string;
    currency: 'INR';
    keyId: string;
};

export type WebhookResult = {
    status: 'confirmed' | 'ignored' | 'accepted';
    bookingId?: string;
};

/*
 * Razorpay orders, capture, and refunds. Amounts come from the booking row.
 * The provider call for a refund or an order sits with the row lock that
 * decides whether that call is allowed. Webhook signature checks happen
 * before any write.
 */
@Injectable()
export class PaymentsService {
    private readonly keyId: string;
    private readonly webhookSecret: string;

    constructor(
        private readonly database: DatabaseTransaction,
        private readonly payments: PaymentsRepository,
        private readonly config: ConfigService,
        @Inject(PAYMENT_PROVIDER)
        private readonly provider: PaymentProviderPort,
    ) {
        this.keyId = config.getOrThrow<string>('RAZORPAY_KEY_ID');
        this.webhookSecret = config.getOrThrow<string>(
            'RAZORPAY_WEBHOOK_SECRET',
        );
    }

    /*
     * Creates one Razorpay order after owner approval. The caller must own
     * the booking, the status must be pending_payment, and the payment
     * deadline must still be in the future. The amount is total_amount.
     * quote is accepted only so a client amount field is rejected. It is
     * not read as money. Approve does not call this method.
     */
    async createOrder(
        customerId: string,
        bookingId: string,
        idempotencyKey: string | undefined,
        quote: CreatePaymentOrderRequestDto,
    ): Promise<PaymentOrderView> {
        if (Object.keys(quote).length > 0) {
            throw new ValidationError(
                'Payment amount cannot be supplied by the client',
            );
        }
        if (!idempotencyKey) {
            throw new ValidationError('Idempotency-Key header is required');
        }
        if (idempotencyKey.length > 255) {
            throw new ValidationError(
                'Idempotency-Key must be at most 255 characters',
            );
        }
        try {
            const prepared = await this.database.transaction(async (tx) => {
                const booking = await this.requirePayable(
                    customerId,
                    bookingId,
                    tx,
                );
                const byKey = await this.payments.findByIdempotency(
                    idempotencyKey,
                    tx,
                );
                if (byKey && byKey.bookingId !== bookingId) {
                    throw new ValidationError(
                        'Idempotency-Key was used with a different request',
                    );
                }
                const existing =
                    byKey ??
                    (await this.payments.findCollectible(bookingId, tx));
                if (existing) return this.existingOrder(existing, booking);
                const inserted = await this.payments.insertPending(
                    {
                        bookingId,
                        amount: booking.totalAmount,
                        idempotencyKey,
                    },
                    tx,
                );
                return { payment: inserted, needsOrder: true as const };
            });
            return this.finishOrder(
                customerId,
                bookingId,
                idempotencyKey,
                prepared,
            );
        } catch (error: unknown) {
            if (error instanceof DomainException) throw error;
            if (postgresUniqueViolation(error)) {
                const resumed = await this.resumeOrder(
                    customerId,
                    bookingId,
                    idempotencyKey,
                );
                if (resumed) return resumed;
                throw new ConflictError('Payment order is in progress');
            }
            throw error;
        }
    }

    /*
     * Verifies the webhook secret against the raw body before any read that
     * can change money. payment.captured is the only path to confirmed.
     * A repeated capture of the same provider payment id is a no-op.
     * An amount other than the stored total does not confirm the booking.
     */
    async captureWebhook(
        rawBody: Buffer | undefined,
        signature: string | undefined,
    ): Promise<WebhookResult> {
        if (!rawBody?.length || !signature) {
            throw new UnauthorizedError('Invalid payment signature');
        }
        if (!verifyRazorpaySignature(rawBody, signature, this.webhookSecret)) {
            throw new UnauthorizedError('Invalid payment signature');
        }
        let parsed: unknown;
        try {
            parsed = JSON.parse(rawBody.toString('utf8')) as unknown;
        } catch {
            throw new ValidationError('Invalid payment event');
        }
        const event = readRazorpayPaymentEvent(parsed);
        if (event === 'invalid')
            throw new ValidationError('Invalid payment event');
        if (event === 'ignored') return { status: 'ignored' };
        if (event.name === 'payment.authorized') {
            await this.captureAuthorized(event);
            return { status: 'accepted' };
        }
        return this.database.transaction((tx) => this.applyCapture(event, tx));
    }

    /*
     * Cancels a confirmed booking before its start. The snapshotted basis
     * points decide the rental and tax refund. The deposit is refunded on
     * its own line. A second call returns the cancelled booking and does
     * not call the provider again. The booking row stays locked for the
     * provider call and the refund insert.
     * cancelledBy defaults to the booking customer. Admin cancel-support
     * passes the staff actor id while still matching the booking customer.
     */
    refundCancellation(
        customerId: string,
        bookingId: string,
        reason: string | null,
        cancelledBy?: string,
    ): Promise<BookingView> {
        const actorId = cancelledBy ?? customerId;
        return this.database.transaction(async (tx) => {
            const booking = await this.payments.lockBooking(bookingId, tx);
            if (!booking || booking.customerId !== customerId) {
                throw new NotFoundError('Booking not found');
            }
            const payment = await this.payments.lockPaymentForRefund(
                bookingId,
                tx,
            );
            if (booking.status === 'cancelled') {
                if (!payment)
                    throw new ConflictError('Booking cannot be cancelled');
                return this.present(booking, tx);
            }
            if (
                booking.status !== 'confirmed' ||
                booking.pickedUpAt !== null ||
                booking.startTime.getTime() <= Date.now()
            ) {
                throw new ConflictError('Booking cannot be cancelled');
            }
            if (!payment?.providerPaymentId || payment.status !== 'succeeded') {
                throw new ConflictError('Booking cannot be cancelled');
            }
            const quote = cancellationRefund({
                rentalAmount: booking.rentalAmount,
                taxAmount: booking.taxAmount,
                depositAmount: booking.depositAmount,
                cancellationFeeBps: booking.cancellationFeeBps,
            });
            const lines: Array<{ kind: RefundKind; amountPaise: bigint }> = [
                { kind: 'rental_tax', amountPaise: quote.rentalTaxRefundPaise },
                { kind: 'deposit', amountPaise: quote.depositRefundPaise },
            ];
            for (const line of lines) {
                if (line.amountPaise === 0n) continue;
                await this.refundLine(
                    payment,
                    booking.id,
                    line.kind,
                    line.amountPaise,
                    tx,
                );
            }
            if (
                quote.rentalTaxRefundPaise + quote.depositRefundPaise ===
                toPaise(payment.amount)
            ) {
                await this.payments.markPaymentRefunded(payment.id, tx);
            }
            const cancelled = await this.payments.markBookingCancelled(
                booking.id,
                actorId,
                reason,
                tx,
            );
            if (!cancelled)
                throw new ConflictError('Booking cannot be cancelled');
            return this.present(cancelled, tx);
        });
    }

    /*
     * Releases held deposits for completed bookings. Owner acceptance
     * qualifies at once. Otherwise the booking's own dispute window must
     * have elapsed and no dispute row may be open. The refund is the deposit
     * minus a resolved withhold. Null or zero withhold refunds the full
     * deposit, including a Phase 5 resolve that set no amounts. no_show rows
     * are not selected. This does not pay the owner.
     */
    async releaseDeposits(now = new Date()): Promise<string[]> {
        const ids = await this.payments.depositReleaseIds(now);
        const released: string[] = [];
        for (const id of ids) {
            const did = await this.releaseOne(id, now);
            if (did) released.push(id);
        }
        return released;
    }

    private async releaseOne(id: string, now: Date): Promise<boolean> {
        return this.database.transaction(async (tx) => {
            const booking = await this.payments.lockDepositRelease(id, now, tx);
            if (!booking || booking.status !== 'completed') return false;
            const withheld = await this.payments.resolvedDepositWithheld(
                id,
                tx,
            );
            const refundPaise = depositReleasePaise({
                depositAmount: booking.depositAmount,
                depositWithheldAmount: withheld,
            });
            if (refundPaise > 0n) {
                const payment = await this.payments.lockPaymentForRefund(
                    id,
                    tx,
                );
                if (!payment?.providerPaymentId) {
                    throw new PersistenceInvariantException();
                }
                await this.refundLine(payment, id, 'deposit', refundPaise, tx);
            }
            const updated = await this.payments.markDepositReleased(id, tx);
            return Boolean(updated);
        });
    }

    private async requirePayable(
        customerId: string,
        bookingId: string,
        tx: DrizzleDbOrTx,
    ): Promise<Booking> {
        const booking = await this.payments.lockBooking(bookingId, tx);
        if (!booking || booking.customerId !== customerId) {
            throw new NotFoundError('Booking not found');
        }
        if (booking.status !== 'pending_payment') {
            throw new ConflictError('Booking can no longer be paid');
        }
        if (
            !booking.paymentDeadlineAt ||
            booking.paymentDeadlineAt.getTime() <= Date.now()
        ) {
            throw new ConflictError('Booking can no longer be paid');
        }
        if (booking.currency !== 'INR') {
            throw new ValidationError('Payment currency is invalid');
        }
        return booking;
    }

    private existingOrder(existing: Payment, booking: Booking) {
        if (toPaise(existing.amount) !== toPaise(booking.totalAmount)) {
            throw new PersistenceInvariantException();
        }
        if (existing.status === 'succeeded' || existing.status === 'refunded') {
            throw new ConflictError('Booking can no longer be paid');
        }
        return {
            payment: existing,
            needsOrder: existing.providerOrderId === null,
        };
    }

    private async finishOrder(
        customerId: string,
        bookingId: string,
        idempotencyKey: string,
        prepared: { payment: Payment; needsOrder: boolean },
    ): Promise<PaymentOrderView> {
        if (!prepared.needsOrder) return this.orderView(prepared.payment);
        const claimed = await this.payments.claimForOrder(prepared.payment.id);
        if (!claimed) {
            const resumed = await this.resumeOrder(
                customerId,
                bookingId,
                idempotencyKey,
            );
            if (resumed) return resumed;
            throw new ValidationError('Payment order is in progress');
        }
        try {
            const amountPaise = toPaise(claimed.amount);
            const order = await this.provider.createOrder({
                amountPaise,
                currency: 'INR',
                receipt: claimed.id,
            });
            if (order.amountPaise !== amountPaise || order.currency !== 'INR') {
                throw new IntegrationFailureException(
                    'Payment provider returned a different amount',
                );
            }
            const attached = await this.payments.attachOrder(
                claimed.id,
                order.providerOrderId,
            );
            if (!attached) throw new PersistenceInvariantException();
            return this.orderView(attached);
        } catch (error) {
            await this.payments.releaseClaim(claimed.id);
            throw error;
        }
    }

    private async resumeOrder(
        customerId: string,
        bookingId: string,
        idempotencyKey: string,
    ): Promise<PaymentOrderView | undefined> {
        return this.database.transaction(async (tx) => {
            const booking = await this.requirePayable(
                customerId,
                bookingId,
                tx,
            );
            const existing = await this.payments.findCollectible(bookingId, tx);
            if (!existing?.providerOrderId) return undefined;
            if (
                existing.idempotencyKey !== idempotencyKey &&
                existing.bookingId !== booking.id
            ) {
                return undefined;
            }
            this.existingOrder(existing, booking);
            return this.orderView(existing);
        });
    }

    private orderView(payment: Payment): PaymentOrderView {
        if (!payment.providerOrderId) throw new PersistenceInvariantException();
        return {
            bookingId: payment.bookingId,
            paymentId: payment.id,
            orderId: payment.providerOrderId,
            amount: fromPaise(toPaise(payment.amount)),
            currency: 'INR',
            keyId: this.keyId,
        };
    }

    private async captureAuthorized(
        event: RazorpayPaymentEvent,
    ): Promise<void> {
        const payment = await this.payments.findByOrderId(event.orderId);
        if (!payment) throw new NotFoundError('Payment order not found');
        if (payment.status === 'succeeded') return;
        if (
            event.currency !== 'INR' ||
            event.amountPaise !== toPaise(payment.amount)
        ) {
            throw new ValidationError(
                'Payment amount does not match the server quote',
            );
        }
        await this.provider.capture({
            providerPaymentId: event.paymentId,
            amountPaise: event.amountPaise,
            currency: 'INR',
        });
    }

    private async applyCapture(
        event: RazorpayPaymentEvent,
        tx: DrizzleDbOrTx,
    ): Promise<WebhookResult> {
        const payment = await this.payments.findByOrderId(event.orderId, tx);
        if (!payment) throw new NotFoundError('Payment order not found');
        const booking = await this.payments.lockBooking(payment.bookingId, tx);
        if (!booking) throw new PersistenceInvariantException();
        if (
            payment.status === 'succeeded' &&
            payment.providerPaymentId === event.paymentId &&
            booking.status === 'confirmed'
        ) {
            return { status: 'confirmed', bookingId: booking.id };
        }
        if (
            payment.providerPaymentId &&
            payment.providerPaymentId !== event.paymentId
        ) {
            throw new ConflictError('Payment was already captured');
        }
        if (
            event.currency !== 'INR' ||
            event.amountPaise !== toPaise(payment.amount) ||
            event.amountPaise !== toPaise(booking.totalAmount)
        ) {
            throw new ValidationError(
                'Payment amount does not match the server quote',
            );
        }
        if (
            booking.status !== 'pending_payment' ||
            !booking.paymentDeadlineAt ||
            booking.paymentDeadlineAt.getTime() <= Date.now()
        ) {
            throw new ConflictError('Booking can no longer be confirmed');
        }
        const captured = await this.payments.markCaptured(
            payment.id,
            event.paymentId,
            new Date(),
            tx,
        );
        if (!captured) throw new ConflictError('Payment was already captured');
        const confirmed = await this.payments.confirmBooking(booking.id, tx);
        if (!confirmed) {
            throw new ConflictError('Booking can no longer be confirmed');
        }
        return { status: 'confirmed', bookingId: confirmed.id };
    }

    /*
     * One provider refund and its row share the caller's transaction and the
     * booking lock. A succeeded row for the same kind is not sent again.
     * A crash after the provider accepts and before commit can leave the
     * provider ahead of this row. The unique kind stops a second committed
     * line. It cannot undo a provider refund that never committed.
     */
    private async refundLine(
        payment: Payment,
        bookingId: string,
        kind: RefundKind,
        amountPaise: bigint,
        tx: DrizzleDbOrTx,
    ): Promise<void> {
        const existing = await this.payments.findRefund(bookingId, kind, tx);
        if (existing?.status === 'succeeded') {
            if (toPaise(existing.amount) !== amountPaise) {
                throw new PersistenceInvariantException();
            }
            return;
        }
        if (!payment.providerPaymentId)
            throw new PersistenceInvariantException();
        const row =
            existing ??
            (await this.payments.insertRefund(
                {
                    bookingId,
                    paymentId: payment.id,
                    kind,
                    amount: fromPaise(amountPaise),
                    idempotencyKey: `${payment.id}:${kind}`,
                },
                tx,
            ));
        const refund = await this.provider.refund({
            providerPaymentId: payment.providerPaymentId,
            amountPaise,
            receipt: row.id,
        });
        if (refund.amountPaise !== amountPaise) {
            throw new IntegrationFailureException(
                'Payment provider returned a different amount',
            );
        }
        const saved = await this.payments.markRefundSucceeded(
            row.id,
            refund.providerRefundId,
            tx,
        );
        if (!saved) throw new PersistenceInvariantException();
    }

    private async present(
        booking: Booking,
        tx: DrizzleDbOrTx,
    ): Promise<BookingView> {
        const vehicle = await this.payments.vehicleSummary(
            booking.vehicleId,
            tx,
        );
        if (!vehicle) throw new PersistenceInvariantException();
        const amount = await this.payments.capturedAmount(booking.id, tx);
        return toBookingView(booking, vehicle, amount);
    }
}
