import { ValidationError } from '@/common/exceptions/domain.exception';

import { toPaise } from './paise';

/*
 * Owner payout v1 is the rental snapshot minus a resolved dispute adjustment.
 * Tax and the security deposit are not included. A null adjustment is no damage.
 * FUTURE(HAP-commission): When product sets commission_bps, deduct HAP share from
 * owner payout here and treat Razorpay fees as absorbed in that commission.
 * Do not invent a rate. Snapshot bps onto the booking at payment capture time.
 * This function does not read commission_bps or commission_bps_snapshot and
 * does not subtract a Razorpay fee.
 */
export function ownerPayoutPaise(input: {
    rentalAmount: string;
    payoutAdjustmentAmount: string | null;
}): bigint {
    const rental = toPaise(input.rentalAmount);
    const adjustment =
        input.payoutAdjustmentAmount == null
            ? 0n
            : toPaise(input.payoutAdjustmentAmount);
    if (adjustment > rental) {
        throw new ValidationError('Payout adjustment exceeds the rental');
    }
    return rental - adjustment;
}

/*
 * Deposit refunded to the customer after a resolved dispute. Null or zero
 * withhold refunds the full deposit. The withheld part is not added to the
 * owner payout. An open dispute never reaches this function: the release
 * predicate excludes it.
 */
export function depositReleasePaise(input: {
    depositAmount: string;
    depositWithheldAmount: string | null;
}): bigint {
    const deposit = toPaise(input.depositAmount);
    const withheld =
        input.depositWithheldAmount == null
            ? 0n
            : toPaise(input.depositWithheldAmount);
    if (withheld > deposit) {
        throw new ValidationError('Deposit withhold exceeds the deposit');
    }
    return deposit - withheld;
}
