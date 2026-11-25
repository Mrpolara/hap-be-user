import { ValidationError } from '@/common/exceptions/domain.exception';

import { depositReleasePaise, ownerPayoutPaise } from './payout';

describe('ownerPayoutPaise', () => {
    it('pays the full rental when the dispute has no adjustment', () => {
        expect(
            ownerPayoutPaise({
                rentalAmount: '200.00',
                payoutAdjustmentAmount: null,
            }),
        ).toBe(20_000n);
    });

    it('subtracts only the dispute adjustment', () => {
        expect(
            ownerPayoutPaise({
                rentalAmount: '200.00',
                payoutAdjustmentAmount: '50.00',
            }),
        ).toBe(15_000n);
        expect(
            ownerPayoutPaise({
                rentalAmount: '200.00',
                payoutAdjustmentAmount: '200.00',
            }),
        ).toBe(0n);
    });

    it('rejects an adjustment above the rental', () => {
        expect(() =>
            ownerPayoutPaise({
                rentalAmount: '200.00',
                payoutAdjustmentAmount: '200.01',
            }),
        ).toThrow(ValidationError);
    });
});

describe('depositReleasePaise', () => {
    it('refunds the full deposit when withhold is null or zero', () => {
        expect(
            depositReleasePaise({
                depositAmount: '500.00',
                depositWithheldAmount: null,
            }),
        ).toBe(50_000n);
        expect(
            depositReleasePaise({
                depositAmount: '500.00',
                depositWithheldAmount: '0.00',
            }),
        ).toBe(50_000n);
    });

    it('refunds the remainder after a partial withhold', () => {
        expect(
            depositReleasePaise({
                depositAmount: '500.00',
                depositWithheldAmount: '200.00',
            }),
        ).toBe(30_000n);
        expect(
            depositReleasePaise({
                depositAmount: '500.00',
                depositWithheldAmount: '500.00',
            }),
        ).toBe(0n);
    });

    it('rejects a withhold above the deposit', () => {
        expect(() =>
            depositReleasePaise({
                depositAmount: '500.00',
                depositWithheldAmount: '500.01',
            }),
        ).toThrow(ValidationError);
    });
});
