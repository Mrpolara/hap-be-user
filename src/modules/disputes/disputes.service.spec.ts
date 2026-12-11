import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { DisputesService } from './disputes.service';

const tx = { tag: 'tx' };

function disputeRow(overrides: Record<string, unknown> = {}) {
    return {
        id: 'dispute-1',
        bookingId: 'booking-1',
        status: 'open' as const,
        reason: 'scratch',
        evidenceDocumentIds: [] as string[],
        openedBy: 'owner-1',
        openedAt: new Date('2026-11-20T00:00:00.000Z'),
        resolution: null,
        resolvedBy: null,
        resolvedAt: null,
        depositWithheldAmount: null,
        payoutAdjustmentAmount: null,
        ...overrides,
    };
}

describe('DisputesService', () => {
    const database = {
        transaction: jest.fn((fn: (handle: unknown) => Promise<unknown>) =>
            fn(tx),
        ),
    };
    const disputes = {
        lockBooking: jest.fn(),
        vehicleOwner: jest.fn(),
        disputeWindowOpen: jest.fn(),
        findByBooking: jest.fn(),
        findPayoutItem: jest.fn(),
        countOwnedDocuments: jest.fn(),
        insertOpen: jest.fn(),
        findById: jest.fn(),
        lockById: jest.fn(),
        markResolved: jest.fn(),
        list: jest.fn(),
    };
    let service: DisputesService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (handle: unknown) => Promise<unknown>) => fn(tx),
        );
        service = new DisputesService(database as never, disputes);
    });

    it('lists open disputes when status is omitted', async () => {
        disputes.list.mockResolvedValue({ rows: [disputeRow()], total: 1 });
        const page = await service.list({});
        expect(disputes.list).toHaveBeenCalledWith(
            expect.objectContaining({
                status: 'open',
                sortBy: 'openedAt',
                sortOrder: 'desc',
                limit: 20,
                offset: 0,
            }),
        );
        expect(page).toEqual({
            items: [
                expect.objectContaining({ id: 'dispute-1', status: 'open' }),
            ],
            page: 1,
            limit: 20,
            total: 1,
        });
    });

    it('opens while the booking is locked and the window is open', async () => {
        disputes.lockBooking.mockResolvedValue({
            id: 'booking-1',
            vehicleId: 'vehicle-1',
            status: 'completed',
            completedAt: new Date(),
            depositStatus: 'held',
        });
        disputes.vehicleOwner.mockResolvedValue({ ownerId: 'owner-1' });
        disputes.disputeWindowOpen.mockResolvedValue(true);
        disputes.findByBooking.mockResolvedValue(undefined);
        disputes.findPayoutItem.mockResolvedValue(undefined);
        disputes.insertOpen.mockResolvedValue(disputeRow());
        const view = await service.open('owner-1', 'booking-1', {
            reason: ' scratch ',
        });
        expect(view.status).toBe('open');
        expect(disputes.insertOpen).toHaveBeenCalledWith(
            expect.objectContaining({
                bookingId: 'booking-1',
                openedBy: 'owner-1',
                reason: 'scratch',
            }),
            tx,
        );
        expect(disputes.lockBooking).toHaveBeenCalledWith('booking-1', tx);
    });

    it('rejects an open after the window or when a dispute already exists', async () => {
        disputes.lockBooking.mockResolvedValue({
            id: 'booking-1',
            vehicleId: 'vehicle-1',
            status: 'completed',
            completedAt: new Date(),
        });
        disputes.vehicleOwner.mockResolvedValue({ ownerId: 'owner-1' });
        disputes.disputeWindowOpen.mockResolvedValue(false);
        await expect(
            service.open('owner-1', 'booking-1', { reason: 'late' }),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(disputes.insertOpen).not.toHaveBeenCalled();

        disputes.disputeWindowOpen.mockResolvedValue(true);
        disputes.findByBooking.mockResolvedValue(disputeRow());
        await expect(
            service.open('owner-1', 'booking-1', { reason: 'again' }),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(disputes.insertOpen).not.toHaveBeenCalled();
    });

    it('hides a booking the caller does not own', async () => {
        disputes.lockBooking.mockResolvedValue({
            id: 'booking-1',
            vehicleId: 'vehicle-1',
            status: 'completed',
            completedAt: new Date(),
        });
        disputes.vehicleOwner.mockResolvedValue({ ownerId: 'other-owner' });
        await expect(
            service.open('owner-1', 'booking-1', { reason: 'nope' }),
        ).rejects.toBeInstanceOf(NotFoundError);
        expect(disputes.insertOpen).not.toHaveBeenCalled();
    });

    it('rejects a withhold above the deposit or after release', async () => {
        disputes.findById.mockResolvedValue(disputeRow());
        disputes.lockBooking.mockResolvedValue({
            id: 'booking-1',
            status: 'completed',
            depositStatus: 'held',
            depositAmount: '500.00',
            rentalAmount: '200.00',
        });
        disputes.lockById.mockResolvedValue(disputeRow());
        await expect(
            service.resolve('admin-1', 'dispute-1', {
                resolution: 'too much',
                depositWithheldAmount: '500.01',
            }),
        ).rejects.toBeInstanceOf(ValidationError);
        disputes.lockBooking.mockResolvedValue({
            id: 'booking-1',
            status: 'completed',
            depositStatus: 'released',
            depositAmount: '500.00',
            rentalAmount: '200.00',
        });
        await expect(
            service.resolve('admin-1', 'dispute-1', {
                resolution: 'already released',
                depositWithheldAmount: '1.00',
            }),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(disputes.markResolved).not.toHaveBeenCalled();
    });

    it('stores a damage split without changing the omitted-amount path', async () => {
        disputes.findById.mockResolvedValue(disputeRow());
        disputes.lockBooking.mockResolvedValue({
            id: 'booking-1',
            status: 'completed',
            depositStatus: 'held',
            depositAmount: '500.00',
            rentalAmount: '200.00',
        });
        disputes.lockById.mockResolvedValue(disputeRow());
        disputes.markResolved.mockResolvedValue(
            disputeRow({
                status: 'resolved',
                resolution: 'panel',
                resolvedBy: 'admin-1',
                resolvedAt: new Date('2026-11-20T01:00:00.000Z'),
                depositWithheldAmount: '200.00',
                payoutAdjustmentAmount: '50.00',
            }),
        );
        const view = await service.resolve('admin-1', 'dispute-1', {
            resolution: ' panel ',
            depositWithheldAmount: '200',
            payoutAdjustmentAmount: '50.00',
        });
        expect(view.depositWithheldAmount).toBe('200.00');
        expect(view.payoutAdjustmentAmount).toBe('50.00');
        expect(disputes.markResolved).toHaveBeenCalledWith(
            'dispute-1',
            expect.objectContaining({
                resolvedBy: 'admin-1',
                resolution: 'panel',
                depositWithheldAmount: '200.00',
                payoutAdjustmentAmount: '50.00',
            }),
            tx,
        );
        expect(disputes.lockBooking).toHaveBeenCalledWith('booking-1', tx);
    });
});
