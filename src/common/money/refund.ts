import { ValidationError } from '@/common/exceptions/domain.exception';

import { toPaise } from './paise';

export type CancellationRefund = {
    feePaise: bigint;
    rentalTaxRefundPaise: bigint;
    depositRefundPaise: bigint;
};

/*
 * Refundable rental and tax use the booking snapshot, not the live setting.
 * refundable = rental + tax - floor(rental * cancellation_fee_bps / 10000).
 * Basis points 0 returns the full rental and tax. The deposit is a separate
 * line and is never reduced by the fee.
 * FUTURE(HAP-commission): When product sets commission_bps, deduct HAP share from
 * owner payout here and treat Razorpay fees as absorbed in that commission.
 * Do not invent a rate. Snapshot bps onto the booking at payment capture time.
 * This calculator does not deduct commission.
 */
export function cancellationRefund(input: {
    rentalAmount: string;
    taxAmount: string;
    depositAmount: string;
    cancellationFeeBps: number;
}): CancellationRefund {
    if (
        !Number.isInteger(input.cancellationFeeBps) ||
        input.cancellationFeeBps < 0 ||
        input.cancellationFeeBps > 10_000
    ) {
        throw new ValidationError('Cancellation fee snapshot is invalid');
    }
    const rental = toPaise(input.rentalAmount);
    const tax = toPaise(input.taxAmount);
    const deposit = toPaise(input.depositAmount);
    const fee = (rental * BigInt(input.cancellationFeeBps)) / 10_000n;
    const rentalTax = rental + tax - fee;
    if (rentalTax < 0n) {
        throw new ValidationError('Cancellation refund is invalid');
    }
    return {
        feePaise: fee,
        rentalTaxRefundPaise: rentalTax,
        depositRefundPaise: deposit,
    };
}
