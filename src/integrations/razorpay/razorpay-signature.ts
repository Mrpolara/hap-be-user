import { createHmac, timingSafeEqual } from 'node:crypto';

/*
 * Razorpay signs the raw request bytes with the webhook secret.
 * Compare the hex digest in constant time. A length mismatch is a failure
 * and must not throw, because the header is attacker-controlled.
 * The secret is an argument so this function never reads the environment.
 */
export function verifyRazorpaySignature(
    rawBody: Buffer,
    signature: string,
    secret: string,
): boolean {
    const provided = signature.trim();
    if (!/^[0-9a-f]{64}$/i.test(provided)) return false;
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const left = Buffer.from(expected, 'hex');
    const right = Buffer.from(provided, 'hex');
    if (left.length !== right.length) return false;
    return timingSafeEqual(left, right);
}
