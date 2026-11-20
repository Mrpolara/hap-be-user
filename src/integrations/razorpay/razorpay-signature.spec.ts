import { createHmac } from 'node:crypto';

import { verifyRazorpaySignature } from './razorpay-signature';

describe('verifyRazorpaySignature', () => {
    const secret = 'phase5-webhook-secret';
    const body = Buffer.from('{"event":"payment.captured"}');

    it('accepts the hex digest of the raw body and rejects tampering', () => {
        const signature = createHmac('sha256', secret)
            .update(body)
            .digest('hex');
        expect(verifyRazorpaySignature(body, signature, secret)).toBe(true);
        expect(
            verifyRazorpaySignature(body, signature.toUpperCase(), secret),
        ).toBe(true);
        expect(
            verifyRazorpaySignature(body, signature, 'other-secret-value'),
        ).toBe(false);
        expect(
            verifyRazorpaySignature(
                Buffer.from('{"event":"payment.failed"}'),
                signature,
                secret,
            ),
        ).toBe(false);
        expect(verifyRazorpaySignature(body, 'short', secret)).toBe(false);
        expect(verifyRazorpaySignature(body, '', secret)).toBe(false);
    });
});
