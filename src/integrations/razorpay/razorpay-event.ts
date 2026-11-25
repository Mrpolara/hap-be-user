/*
 * Narrows a verified webhook JSON value. Only captured and authorized
 * payment entities are actionable. Captured is the only event that may
 * confirm a booking. Other known events are ignored after the signature check.
 */
export type RazorpayPaymentEvent = {
    name: 'payment.captured' | 'payment.authorized';
    orderId: string;
    paymentId: string;
    amountPaise: bigint;
    currency: string;
};

export function readRazorpayPaymentEvent(
    value: unknown,
): RazorpayPaymentEvent | 'ignored' | 'invalid' {
    if (!value || typeof value !== 'object') return 'invalid';
    const eventName = (value as { event?: unknown }).event;
    if (typeof eventName !== 'string') return 'invalid';
    if (
        eventName !== 'payment.captured' &&
        eventName !== 'payment.authorized'
    ) {
        return 'ignored';
    }
    const payload = (value as { payload?: unknown }).payload;
    if (!payload || typeof payload !== 'object') return 'invalid';
    const payment = (payload as { payment?: unknown }).payment;
    if (!payment || typeof payment !== 'object') return 'invalid';
    const entity = (payment as { entity?: unknown }).entity;
    if (!entity || typeof entity !== 'object') return 'invalid';
    const row = entity as {
        id?: unknown;
        order_id?: unknown;
        amount?: unknown;
        currency?: unknown;
    };
    if (typeof row.id !== 'string' || row.id.length === 0) return 'invalid';
    if (typeof row.order_id !== 'string' || row.order_id.length === 0) {
        return 'invalid';
    }
    if (typeof row.amount !== 'number' || !Number.isInteger(row.amount)) {
        return 'invalid';
    }
    if (row.amount < 0) return 'invalid';
    if (typeof row.currency !== 'string') return 'invalid';
    return {
        name: eventName,
        orderId: row.order_id,
        paymentId: row.id,
        amountPaise: BigInt(row.amount),
        currency: row.currency,
    };
}
