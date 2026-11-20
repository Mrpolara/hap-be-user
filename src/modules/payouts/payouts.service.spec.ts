import { PayoutsRepository } from './payouts.repository';
import { PayoutsService } from './payouts.service';

const tx = { tag: 'tx' };

describe('PayoutsService', () => {
    const database = {
        transaction: jest.fn((fn: (handle: unknown) => Promise<unknown>) =>
            fn(tx),
        ),
    };
    const payouts = {
        eligibleBookingIds: jest.fn(),
        lockEligible: jest.fn(),
        ownerId: jest.fn(),
        payoutAdjustment: jest.fn(),
        insertPayout: jest.fn(),
        insertItem: jest.fn(),
    };
    let service: PayoutsService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (handle: unknown) => Promise<unknown>) => fn(tx),
        );
        service = new PayoutsService(database as never, payouts as never);
    });

    it('pays the rental once and does not deduct commission', async () => {
        payouts.eligibleBookingIds.mockResolvedValue(['booking-1']);
        payouts.lockEligible.mockResolvedValue({
            id: 'booking-1',
            vehicleId: 'vehicle-1',
            completedAt: new Date('2026-11-01T00:00:00.000Z'),
            rentalAmount: '200.00',
        });
        payouts.ownerId.mockResolvedValue('owner-1');
        payouts.payoutAdjustment.mockResolvedValue(null);
        payouts.insertPayout.mockResolvedValue('payout-1');
        await expect(service.createEligiblePayouts()).resolves.toEqual([
            'booking-1',
        ]);
        expect(payouts.insertPayout).toHaveBeenCalledWith(
            'booking-1',
            'owner-1',
            '200.00',
            tx,
        );
        expect(payouts.insertItem).toHaveBeenCalledWith(
            'payout-1',
            'booking-1',
            '200.00',
            tx,
        );
    });

    it('subtracts a resolved adjustment and skips a booking the lock rejects', async () => {
        payouts.eligibleBookingIds.mockResolvedValue([
            'booking-1',
            'booking-2',
        ]);
        payouts.lockEligible.mockImplementation((id: string) => {
            if (id === 'booking-2') return undefined;
            return {
                id,
                vehicleId: 'vehicle-1',
                completedAt: new Date(),
                rentalAmount: '200.00',
            };
        });
        payouts.ownerId.mockResolvedValue('owner-1');
        payouts.payoutAdjustment.mockResolvedValue('50.00');
        payouts.insertPayout.mockResolvedValue('payout-1');
        await expect(service.createEligiblePayouts()).resolves.toEqual([
            'booking-1',
        ]);
        expect(payouts.insertPayout).toHaveBeenCalledTimes(1);
        expect(payouts.insertPayout).toHaveBeenCalledWith(
            'booking-1',
            'owner-1',
            '150.00',
            tx,
        );
    });

    it('treats a duplicate payout item as already paid', async () => {
        payouts.eligibleBookingIds.mockResolvedValue(['booking-1']);
        payouts.lockEligible.mockResolvedValue({
            id: 'booking-1',
            vehicleId: 'vehicle-1',
            completedAt: new Date(),
            rentalAmount: '200.00',
        });
        payouts.ownerId.mockResolvedValue('owner-1');
        payouts.payoutAdjustment.mockResolvedValue(null);
        payouts.insertPayout.mockResolvedValue('payout-1');
        payouts.insertItem.mockRejectedValue({
            code: '23505',
            constraint: 'payout_items_booking_id_unique',
        });
        await expect(service.createEligiblePayouts()).resolves.toEqual([]);
    });
});

/*
 * Reads SQL text and the column names the predicate references.
 * Stops at a column name so the rest of the bookings table is not included.
 */
function sqlText(value: unknown, seen = new Set<unknown>()): string {
    if (typeof value === 'string') return ` ${value} `;
    if (!value || typeof value !== 'object' || seen.has(value)) return '';
    seen.add(value);
    const record = value as {
        queryChunks?: unknown[];
        name?: unknown;
        value?: unknown;
    };
    if (Array.isArray(record.queryChunks)) {
        return record.queryChunks.map((item) => sqlText(item, seen)).join('');
    }
    if (Array.isArray(record.value)) {
        return record.value.map((item) => sqlText(item, seen)).join('');
    }
    if (typeof record.name === 'string') return ` ${record.name} `;
    if (typeof record.value === 'string') return ` ${record.value} `;
    return '';
}

describe('payout eligibility predicate', () => {
    it('uses the dispute window and does not use vehicle acceptance', () => {
        const repository = new PayoutsRepository({} as never);
        const text = sqlText(repository.eligibleWhere(new Date()));
        expect(text).toContain('completed_at');
        expect(text).toContain('dispute_window_days_snapshot');
        expect(text).toContain('open');
        expect(text).not.toContain('vehicle_accepted');
        expect(text).not.toContain('commission');
    });
});
