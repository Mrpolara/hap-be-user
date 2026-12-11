import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { AdminOpsService } from './admin-ops.service';

describe('AdminOpsService', () => {
    const ops = {
        listBookings: jest.fn(),
        findBookingDetail: jest.fn(),
        lockBooking: jest.fn(),
        replaceBookingStatus: jest.fn(),
        insertAudit: jest.fn(),
        listPayments: jest.fn(),
        findPaymentDetail: jest.fn(),
        listPayouts: jest.fn(),
        getPlatformSettings: jest.fn(),
        patchPlatformSettings: jest.fn(),
        listTaxRules: jest.fn(),
        dashboardCounters: jest.fn(),
    };
    const payments = { refundCancellation: jest.fn() };
    const database = {
        transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
            fn({}),
        ),
    };
    const logger = { info: jest.fn() };
    let service: AdminOpsService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (tx: unknown) => Promise<unknown>) => fn({}),
        );
        service = new AdminOpsService(
            ops as never,
            payments as never,
            database as never,
            logger as never,
        );
    });

    it('cancels unpaid bookings with audit and admin cancelledBy', async () => {
        ops.lockBooking.mockResolvedValue({
            id: 'b1',
            status: 'pending_payment',
            customerId: 'c1',
            startTime: new Date(Date.now() + 86_400_000),
            pickedUpAt: null,
        });
        ops.replaceBookingStatus.mockResolvedValue({
            id: 'b1',
            status: 'cancelled',
        });
        ops.findBookingDetail.mockResolvedValue({
            booking: {
                id: 'b1',
                customerId: 'c1',
                vehicleId: 'v1',
                status: 'cancelled',
                startTime: new Date(),
                endTime: new Date(),
                totalAmount: '100.00',
                depositStatus: 'uncollected',
                rentalAmount: '80.00',
                taxAmount: '14.40',
                depositAmount: '5.60',
                currency: 'INR',
                cancellationFeeBps: 0,
                paymentDeadlineAt: null,
                cancelledAt: new Date(),
                cancelledBy: 'admin-1',
                cancellationReason: 'support',
                pickedUpAt: null,
                completedAt: null,
                createdAt: new Date(),
            },
            vehicleBrand: 'Honda',
            vehicleModel: 'Activa',
            vehicleType: 'moped',
            vehicleColor: 'Red',
            ownerId: 'o1',
            customerPhone: '+919876543210',
            payments: [],
            refunds: [],
        });
        const detail = await service.cancelBooking('admin-1', 'b1', 'support');
        expect(ops.replaceBookingStatus).toHaveBeenCalledWith(
            'b1',
            ['pending_owner_approval', 'pending_payment'],
            expect.objectContaining({
                status: 'cancelled',
                cancelledBy: 'admin-1',
                cancellationReason: 'support',
            }),
            {},
        );
        expect(ops.insertAudit).toHaveBeenCalled();
        expect(payments.refundCancellation).not.toHaveBeenCalled();
        expect(detail.status).toBe('cancelled');
    });

    it('delegates paid cancel to payments with admin cancelledBy', async () => {
        ops.lockBooking.mockResolvedValue({
            id: 'b1',
            status: 'confirmed',
            customerId: 'c1',
            startTime: new Date(Date.now() + 86_400_000),
            pickedUpAt: null,
        });
        payments.refundCancellation.mockResolvedValue({});
        ops.findBookingDetail.mockResolvedValue({
            booking: {
                id: 'b1',
                customerId: 'c1',
                vehicleId: 'v1',
                status: 'cancelled',
                startTime: new Date(),
                endTime: new Date(),
                totalAmount: '100.00',
                depositStatus: 'released',
                rentalAmount: '80.00',
                taxAmount: '14.40',
                depositAmount: '5.60',
                currency: 'INR',
                cancellationFeeBps: 0,
                paymentDeadlineAt: null,
                cancelledAt: new Date(),
                cancelledBy: 'admin-1',
                cancellationReason: null,
                pickedUpAt: null,
                completedAt: null,
                createdAt: new Date(),
            },
            vehicleBrand: 'Honda',
            vehicleModel: 'Activa',
            vehicleType: 'moped',
            vehicleColor: 'Red',
            ownerId: 'o1',
            customerPhone: null,
            payments: [],
            refunds: [],
        });
        await service.cancelBooking('admin-1', 'b1');
        expect(payments.refundCancellation).toHaveBeenCalledWith(
            'c1',
            'b1',
            null,
            'admin-1',
        );
    });

    it('refuses cancel after trip start', async () => {
        ops.lockBooking.mockResolvedValue({
            id: 'b1',
            status: 'active',
            customerId: 'c1',
            startTime: new Date(Date.now() - 1000),
            pickedUpAt: new Date(),
        });
        await expect(
            service.cancelBooking('admin-1', 'b1'),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('rejects empty settings patch', async () => {
        await expect(
            service.patchPlatformSettings('admin-1', {}),
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('patches platform settings including reserved commission_bps', async () => {
        const updatedAt = new Date('2026-03-01T00:00:00.000Z');
        ops.patchPlatformSettings.mockResolvedValue({
            cancellationFeeBps: 500,
            commissionBps: 1000,
            paymentDeadlineMinutes: 30,
            ownerApprovalDeadlineMinutes: 1440,
            disputeWindowDays: 7,
            kycRetentionYears: 3,
            accountErasurePolicyConfirmed: true,
            requiredVehicleDocumentTypes: ['rc'],
            requiredCommercialVehicleDocumentTypes: ['rc', 'permit'],
            updatedAt,
        });
        const view = await service.patchPlatformSettings('admin-1', {
            commissionBps: 1000,
            cancellationFeeBps: 500,
        });
        expect(ops.patchPlatformSettings).toHaveBeenCalledWith(
            { commissionBps: 1000, cancellationFeeBps: 500 },
            'admin-1',
            {},
        );
        expect(view.commissionBps).toBe(1000);
        expect(view.commissionReserved).toBe(true);
        expect(view.cancellationFeeBps).toBe(500);
    });

    it('throws when booking detail is missing', async () => {
        ops.findBookingDetail.mockResolvedValue(undefined);
        await expect(service.getBooking('missing')).rejects.toBeInstanceOf(
            NotFoundError,
        );
    });
});
