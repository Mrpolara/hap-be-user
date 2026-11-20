import { Injectable } from '@nestjs/common';

import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';
import { fromPaise } from '@/common/money/paise';
import { ownerPayoutPaise } from '@/common/money/payout';
import { postgresUniqueViolation } from '@/common/persistence/postgres-error';
import { DatabaseTransaction } from '@/database/database-transaction.service';

import { PayoutsRepository } from './payouts.repository';

/*
 * Creates pending owner payouts. One booking produces one payout and one
 * payout item. The amount is the rental share after a dispute adjustment.
 * This does not call a payout provider and does not release deposits.
 */
@Injectable()
export class PayoutsService {
    constructor(
        private readonly database: DatabaseTransaction,
        private readonly payouts: PayoutsRepository,
    ) {}

    /*
     * Pays bookings that are completed, past their own dispute window, and
     * have no open dispute. vehicle_accepted_at is not a shortcut.
     * The booking lock, the payout insert, and the payout item insert commit
     * together. payout_items.booking_id is unique, so a racing insert pays once.
     * FUTURE(HAP-commission): When product sets commission_bps, deduct HAP share from
     * owner payout here and treat Razorpay fees as absorbed in that commission.
     * Do not invent a rate. Snapshot bps onto the booking at payment capture time.
     * The amount below is ownerPayoutPaise of the rental snapshot only.
     */
    async createEligiblePayouts(now = new Date()): Promise<string[]> {
        const ids = await this.payouts.eligibleBookingIds(now);
        const created: string[] = [];
        for (const id of ids) {
            if (await this.createOne(id, now)) created.push(id);
        }
        return created;
    }

    private async createOne(id: string, now: Date): Promise<boolean> {
        try {
            return await this.database.transaction(async (tx) => {
                const booking = await this.payouts.lockEligible(id, now, tx);
                if (!booking?.completedAt) return false;
                const ownerId = await this.payouts.ownerId(
                    booking.vehicleId,
                    tx,
                );
                if (!ownerId) throw new PersistenceInvariantException();
                const adjustment = await this.payouts.payoutAdjustment(id, tx);
                const amount = fromPaise(
                    ownerPayoutPaise({
                        rentalAmount: booking.rentalAmount,
                        payoutAdjustmentAmount: adjustment,
                    }),
                );
                const payoutId = await this.payouts.insertPayout(
                    booking.id,
                    ownerId,
                    amount,
                    tx,
                );
                if (!payoutId) throw new PersistenceInvariantException();
                await this.payouts.insertItem(payoutId, booking.id, amount, tx);
                return true;
            });
        } catch (error: unknown) {
            if (
                postgresUniqueViolation(error) ===
                'payout_items_booking_id_unique'
            ) {
                return false;
            }
            throw error;
        }
    }
}
