import { cancellationRefund } from './refund';

describe('cancellationRefund', () => {
    const amounts = {
        rentalAmount: '200.00',
        taxAmount: '36.00',
        depositAmount: '500.00',
    };

    it('refunds full rental and tax at 0 bps and leaves the deposit intact', () => {
        expect(
            cancellationRefund({ ...amounts, cancellationFeeBps: 0 }),
        ).toEqual({
            feePaise: 0n,
            rentalTaxRefundPaise: 23_600n,
            depositRefundPaise: 50_000n,
        });
    });

    it('floors the rental fee and does not apply it to the deposit', () => {
        expect(
            cancellationRefund({ ...amounts, cancellationFeeBps: 1000 }),
        ).toEqual({
            feePaise: 2_000n,
            rentalTaxRefundPaise: 21_600n,
            depositRefundPaise: 50_000n,
        });
        expect(
            cancellationRefund({ ...amounts, cancellationFeeBps: 10_000 }),
        ).toEqual({
            feePaise: 20_000n,
            rentalTaxRefundPaise: 3_600n,
            depositRefundPaise: 50_000n,
        });
        expect(
            cancellationRefund({
                rentalAmount: '10.01',
                taxAmount: '0.00',
                depositAmount: '1.00',
                cancellationFeeBps: 1,
            }).feePaise,
        ).toBe(0n);
    });
});
