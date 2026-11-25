import { createHash } from 'node:crypto';

import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import type { Booking } from '@/database/types';

import { BookingsService } from './bookings.service';

const NOW = new Date('2026-06-01T00:00:00.000Z');
const START = '2026-06-02T00:00:00.000Z';
const END = '2026-06-04T00:00:00.000Z';

function booking(overrides: Partial<Booking> = {}): Booking {
    return {
        id: 'booking-1',
        customerId: 'customer-1',
        vehicleId: 'vehicle-1',
        startTime: new Date(START),
        endTime: new Date(END),
        pickupAddress: null,
        dropoffAddress: null,
        pickupLatitude: null,
        pickupLongitude: null,
        dropoffLatitude: null,
        dropoffLongitude: null,
        totalAmount: '236.00',
        holdExpiresAt: null,
        rentalAmount: '200.00',
        extrasAmount: '0.00',
        taxAmount: '36.00',
        depositAmount: '0.00',
        currency: 'INR',
        taxRateSnapshot: '0.1800',
        dailyRateSnapshot: '100.00',
        cancellationFeeBps: 0,
        commissionBpsSnapshot: null,
        disputeWindowDaysSnapshot: 7,
        pickedUpAt: null,
        completedAt: null,
        vehicleAcceptedAt: null,
        depositStatus: 'uncollected',
        paymentDeadlineAt: null,
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        status: 'pending_owner_approval',
        createdAt: NOW,
        updatedAt: NOW,
        ...overrides,
    };
}

const summary = {
    id: 'vehicle-1',
    brand: 'HAP',
    model: 'One',
    vehicleType: 'bike',
    color: 'Blue',
};

describe('BookingsService', () => {
    const tx = { tag: 'tx' };
    const database = {
        transaction: jest.fn((fn: (handle: unknown) => Promise<unknown>) =>
            fn(tx),
        ),
    };
    const repository = {
        listForCustomer: jest.fn(),
        listForOwner: jest.fn(),
        findForCustomer: jest.fn(),
        lockById: jest.fn(),
        vehicleOwner: jest.fn(),
        findIdempotency: jest.fn(),
        insertIdempotency: jest.fn(),
        lockVehicle: jest.fn(),
        findVerifiedLicense: jest.fn(),
        findActiveTaxRule: jest.fn(),
        readPlatformSettings: jest.fn(),
        inventoryOverlap: jest.fn(),
        insertBooking: jest.fn(),
        bindIdempotency: jest.fn(),
        replaceStatus: jest.fn(),
        expireDue: jest.fn(),
        transitionNoShows: jest.fn(),
    };
    const payments = { refundCancellation: jest.fn() };
    let service: BookingsService;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (handle: unknown) => Promise<unknown>) => fn(tx),
        );
        repository.findIdempotency.mockResolvedValue(undefined);
        repository.lockVehicle.mockResolvedValue({
            vehicle: {
                id: 'vehicle-1',
                ownerId: 'owner-1',
                status: 'active',
                dailyRate: '100.00',
                securityDeposit: '0.00',
                brand: 'HAP',
                model: 'One',
                vehicleType: 'bike',
                color: 'Blue',
            },
            countryCode: 'IN',
            cityActive: true,
            ownerStatus: 'active',
            ownerDeletedAt: null,
        });
        repository.findVerifiedLicense.mockResolvedValue({
            expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        });
        repository.findActiveTaxRule.mockResolvedValue({ rate: '0.1800' });
        repository.readPlatformSettings.mockResolvedValue({
            cancellationFeeBps: 0,
            disputeWindowDays: 7,
            paymentDeadlineMinutes: 45,
            ownerApprovalDeadlineMinutes: 1440,
        });
        repository.inventoryOverlap.mockResolvedValue(false);
        repository.insertBooking.mockImplementation(
            (values: Partial<Booking>) => Promise.resolve(booking(values)),
        );
        repository.findForCustomer.mockResolvedValue({
            booking: booking(),
            vehicle: summary,
        });
        service = new BookingsService(
            database as never,
            repository as never,
            payments as never,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    const body = { vehicleId: 'vehicle-1', startAt: START, endAt: END };

    it('creates an unpaid owner-approval quote and hides owner coordinates', async () => {
        const view = await service.create('customer-1', 'key-1', body);
        expect(view).toMatchObject({
            id: 'booking-1',
            status: 'pending_owner_approval',
            startAt: new Date(START),
            endAt: new Date(END),
            amountCharged: '0.00',
            rentalAmount: '200.00',
            taxAmount: '36.00',
            depositAmount: '0.00',
            totalAmount: '236.00',
            dailyRate: '100.00',
            paymentDeadlineAt: null,
            vehicle: summary,
        });
        expect(view).not.toHaveProperty('ownerId');
        expect(view).not.toHaveProperty('startTime');
        expect(view.vehicle).not.toHaveProperty('ownerId');
        expect(view.vehicle).not.toHaveProperty('latitude');
        expect(view.vehicle).not.toHaveProperty('longitude');
        expect(repository.insertBooking).toHaveBeenCalledWith(
            expect.objectContaining({
                status: 'pending_owner_approval',
                commissionBpsSnapshot: null,
                cancellationFeeBps: 0,
            }),
            tx,
        );
        expect(repository.inventoryOverlap).toHaveBeenCalledWith(
            'vehicle-1',
            new Date(START),
            new Date(END),
            tx,
        );
    });

    it('rejects a trip shorter than 24 hours before opening a transaction', async () => {
        await expect(
            service.create('customer-1', 'key-1', {
                ...body,
                endAt: '2026-06-02T23:00:00.000Z',
            }),
        ).rejects.toBeInstanceOf(ValidationError);
        expect(database.transaction).not.toHaveBeenCalled();
    });

    it('accepts a trip of exactly 24 hours', async () => {
        await service.create('customer-1', 'key-1', {
            ...body,
            endAt: '2026-06-03T00:00:00.000Z',
        });
        expect(repository.insertBooking).toHaveBeenCalledWith(
            expect.objectContaining({ rentalAmount: '100.00' }),
            tx,
        );
    });

    it('does not reveal that the caller owns the vehicle', async () => {
        repository.lockVehicle.mockResolvedValue({
            vehicle: {
                id: 'vehicle-1',
                ownerId: 'customer-1',
                status: 'active',
                dailyRate: '100.00',
                securityDeposit: '0.00',
                brand: 'HAP',
                model: 'One',
                vehicleType: 'bike',
                color: 'Blue',
            },
            countryCode: 'IN',
            cityActive: true,
            ownerStatus: 'active',
            ownerDeletedAt: null,
        });
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toBeInstanceOf(NotFoundError);
        expect(repository.insertBooking).not.toHaveBeenCalled();
    });

    it('requires a verified license that covers the trip end', async () => {
        repository.findVerifiedLicense.mockResolvedValue(undefined);
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toThrow('A verified driving license is required');
        repository.findVerifiedLicense.mockResolvedValue({
            expiresAt: new Date('2026-06-03T00:00:00.000Z'),
        });
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toThrow('A verified driving license is required');
    });

    it('rejects a half-open overlap before insert', async () => {
        repository.inventoryOverlap.mockResolvedValue(true);
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(repository.insertBooking).not.toHaveBeenCalled();
    });

    it('maps a Drizzle exclusion cause to a conflict', async () => {
        repository.insertBooking.mockRejectedValue({
            name: 'DrizzleQueryError',
            cause: { code: '23P01' },
        });
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('replays the same idempotency key and rejects a different body', async () => {
        repository.findIdempotency.mockResolvedValue({
            requestHash: createHash('sha256')
                .update(JSON.stringify(body))
                .digest('hex'),
            bookingId: 'booking-1',
        });
        const view = await service.create('customer-1', 'key-1', body);
        expect(view.id).toBe('booking-1');
        expect(repository.insertIdempotency).not.toHaveBeenCalled();
        repository.findIdempotency.mockResolvedValue({
            requestHash: 'other',
            bookingId: 'booking-1',
        });
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toThrow('different request');
    });

    it('treats a unique idempotency conflict with a null booking id as in flight', async () => {
        repository.insertIdempotency.mockRejectedValue({
            cause: {
                code: '23505',
                constraint: 'booking_idempotency_customer_id_key_idx',
            },
        });
        const hash = createHash('sha256')
            .update(JSON.stringify(body))
            .digest('hex');
        repository.findIdempotency
            .mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce({
                requestHash: hash,
                bookingId: null,
            });
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toThrow('Booking request is in progress');
        repository.findIdempotency.mockReset();
        repository.findIdempotency
            .mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce(undefined);
        await expect(
            service.create('customer-1', 'key-1', body),
        ).rejects.toThrow('Booking request is in progress');
    });

    it('returns the original booking when a concurrent insert loses the idempotency key', async () => {
        const hash = createHash('sha256')
            .update(JSON.stringify(body))
            .digest('hex');
        repository.insertIdempotency.mockRejectedValue({
            cause: {
                code: '23505',
                constraint: 'booking_idempotency_customer_id_key_idx',
            },
        });
        repository.findIdempotency
            .mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce({
                requestHash: hash,
                bookingId: 'booking-1',
            });
        const view = await service.create('customer-1', 'key-1', body);
        expect(view.id).toBe('booking-1');
        expect(view.amountCharged).toBe('0.00');
    });

    it('approves only pending_owner_approval and copies the payment deadline', async () => {
        repository.lockById.mockResolvedValue(booking());
        repository.vehicleOwner.mockResolvedValue({
            ...summary,
            ownerId: 'owner-1',
        });
        repository.replaceStatus.mockImplementation(
            (_id: string, _from: string[], patch: Partial<Booking>) =>
                Promise.resolve(
                    booking({ ...patch, status: 'pending_payment' }),
                ),
        );
        const view = await service.approve('owner-1', 'booking-1');
        expect(view.status).toBe('pending_payment');
        expect(view.paymentDeadlineAt?.toISOString()).toBe(
            '2026-06-01T00:45:00.000Z',
        );
        expect(view.amountCharged).toBe('0.00');
        repository.lockById.mockResolvedValue(
            booking({ status: 'pending_payment' }),
        );
        await expect(
            service.approve('owner-1', 'booking-1'),
        ).rejects.toBeInstanceOf(ConflictError);
        repository.vehicleOwner.mockResolvedValue({
            ...summary,
            ownerId: 'other-owner',
        });
        repository.lockById.mockResolvedValue(booking());
        await expect(
            service.approve('owner-1', 'booking-1'),
        ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('rejects only a pending owner request', async () => {
        repository.lockById.mockResolvedValue(booking());
        repository.vehicleOwner.mockResolvedValue({
            ...summary,
            ownerId: 'owner-1',
        });
        repository.replaceStatus.mockResolvedValue(
            booking({ status: 'rejected' }),
        );
        const view = await service.reject('owner-1', 'booking-1');
        expect(view.status).toBe('rejected');
        expect(view.amountCharged).toBe('0.00');
        expect(repository.replaceStatus).toHaveBeenCalledWith(
            'booking-1',
            ['pending_owner_approval'],
            { status: 'rejected' },
            tx,
        );
    });

    it('cancels unpaid statuses and records who cancelled', async () => {
        repository.lockById.mockResolvedValue(
            booking({ status: 'pending_payment' }),
        );
        repository.replaceStatus.mockResolvedValue(
            booking({
                status: 'cancelled',
                cancelledAt: NOW,
                cancelledBy: 'customer-1',
                cancellationReason: 'plans changed',
            }),
        );
        repository.vehicleOwner.mockResolvedValue(summary);
        const view = await service.cancel('customer-1', 'booking-1', {
            reason: ' plans changed ',
        });
        expect(view.status).toBe('cancelled');
        expect(view.amountCharged).toBe('0.00');
        expect(repository.replaceStatus).toHaveBeenCalledWith(
            'booking-1',
            ['pending_owner_approval', 'pending_payment'],
            expect.objectContaining({
                status: 'cancelled',
                cancelledBy: 'customer-1',
                cancellationReason: 'plans changed',
            }),
            tx,
        );
        payments.refundCancellation.mockResolvedValue(
            booking({ status: 'cancelled' }),
        );
        repository.lockById.mockResolvedValue(
            booking({ status: 'confirmed', pickedUpAt: null }),
        );
        await service.cancel('customer-1', 'booking-1', {});
        expect(payments.refundCancellation).toHaveBeenCalledWith(
            'customer-1',
            'booking-1',
            null,
        );
        payments.refundCancellation.mockClear();
        repository.lockById.mockResolvedValue(booking({ status: 'active' }));
        await expect(
            service.cancel('customer-1', 'booking-1', {}),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(payments.refundCancellation).not.toHaveBeenCalled();
        repository.lockById.mockResolvedValue(booking({ customerId: 'other' }));
        await expect(
            service.cancel('customer-1', 'booking-1', {}),
        ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('asks the repository to expire due bookings', async () => {
        repository.expireDue.mockResolvedValue(['booking-1']);
        await expect(service.expireDue(NOW)).resolves.toEqual(['booking-1']);
        expect(repository.expireDue).toHaveBeenCalledWith(NOW);
        expect(repository.transitionNoShows).not.toHaveBeenCalled();
    });

    it('asks the repository to mark no-shows without expiring unpaid rows', async () => {
        repository.transitionNoShows.mockResolvedValue(['booking-1']);
        await expect(service.transitionNoShows(NOW)).resolves.toEqual([
            'booking-1',
        ]);
        expect(repository.transitionNoShows).toHaveBeenCalledWith(NOW);
        expect(repository.expireDue).not.toHaveBeenCalled();
    });
});
