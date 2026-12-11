import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { ReviewsService } from './reviews.service';

const tx = { tag: 'tx' };

const booking = {
    id: 'booking-1',
    vehicleId: 'vehicle-1',
    customerId: 'customer-1',
    status: 'completed' as const,
};

const reviewRow = {
    id: 'review-1',
    bookingId: 'booking-1',
    vehicleId: 'vehicle-1',
    customerId: 'customer-1',
    rating: 5,
    comment: 'great',
    hiddenAt: null,
    hiddenBy: null,
    createdAt: new Date('2026-11-20T00:00:00.000Z'),
    updatedAt: new Date('2026-11-20T00:00:00.000Z'),
};

describe('ReviewsService', () => {
    const database = {
        transaction: jest.fn((fn: (handle: unknown) => Promise<unknown>) =>
            fn(tx),
        ),
    };
    const reviews = {
        lockBookingForCustomer: jest.fn(),
        insert: jest.fn(),
        update: jest.fn(),
        lockById: jest.fn(),
        markHidden: jest.fn(),
        listForAdmin: jest.fn(),
    };
    let service: ReviewsService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (handle: unknown) => Promise<unknown>) => fn(tx),
        );
        service = new ReviewsService(database as never, reviews);
    });

    it('creates a review for a completed booking', async () => {
        reviews.lockBookingForCustomer.mockResolvedValue(booking);
        reviews.insert.mockResolvedValue(reviewRow);
        const view = await service.create('customer-1', 'booking-1', {
            rating: 5,
            comment: ' great ',
        });
        expect(view.rating).toBe(5);
        expect(reviews.insert).toHaveBeenCalledWith(
            expect.objectContaining({
                bookingId: 'booking-1',
                vehicleId: 'vehicle-1',
                customerId: 'customer-1',
                comment: 'great',
            }),
            tx,
        );
    });

    it('rejects reviews before completion', async () => {
        reviews.lockBookingForCustomer.mockResolvedValue({
            ...booking,
            status: 'active',
        });
        await expect(
            service.create('customer-1', 'booking-1', { rating: 4 }),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('maps duplicate booking reviews to ConflictError', async () => {
        reviews.lockBookingForCustomer.mockResolvedValue(booking);
        reviews.insert.mockRejectedValue({
            cause: {
                code: '23505',
                constraint: 'vehicle_reviews_booking_id_idx',
            },
        });
        await expect(
            service.create('customer-1', 'booking-1', { rating: 4 }),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('updates rating for an existing review', async () => {
        reviews.lockBookingForCustomer.mockResolvedValue(booking);
        reviews.update.mockResolvedValue({ ...reviewRow, rating: 3 });
        const view = await service.update('customer-1', 'booking-1', {
            rating: 3,
        });
        expect(view.rating).toBe(3);
    });

    it('requires at least one field on update', async () => {
        await expect(
            service.update('customer-1', 'booking-1', {}),
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('maps the eligibility trigger to ConflictError', async () => {
        reviews.lockBookingForCustomer.mockResolvedValue(booking);
        reviews.insert.mockRejectedValue({
            cause: {
                code: '23514',
                message: 'vehicle_reviews booking eligibility failed',
            },
        });
        await expect(
            service.create('customer-1', 'booking-1', { rating: 4 }),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('hides a visible review and leaves a second hide unchanged', async () => {
        reviews.lockById.mockResolvedValue(reviewRow);
        reviews.markHidden.mockResolvedValue({
            ...reviewRow,
            hiddenAt: new Date('2026-11-20T01:00:00.000Z'),
            hiddenBy: 'admin-1',
        });
        const hidden = await service.hide('admin-1', 'review-1');
        expect(hidden.hiddenAt).toBe('2026-11-20T01:00:00.000Z');
        expect(reviews.markHidden).toHaveBeenCalledWith(
            'review-1',
            'admin-1',
            expect.any(Date),
            tx,
        );
        reviews.lockById.mockResolvedValue({
            ...reviewRow,
            hiddenAt: new Date('2026-11-20T01:00:00.000Z'),
            hiddenBy: 'admin-1',
        });
        await service.hide('admin-1', 'review-1');
        expect(reviews.markHidden).toHaveBeenCalledTimes(1);
    });

    it('hides another customer booking as not found', async () => {
        reviews.lockBookingForCustomer.mockResolvedValue(undefined);
        await expect(
            service.create('customer-1', 'booking-1', { rating: 4 }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('lists admin reviews with list contract fields', async () => {
        reviews.listForAdmin.mockResolvedValue({
            rows: [reviewRow],
            total: 1,
        });
        const page = await service.listForAdmin({ page: 1, limit: 20 });
        expect(reviews.listForAdmin).toHaveBeenCalledWith(
            expect.objectContaining({
                sortBy: 'createdAt',
                sortOrder: 'desc',
                limit: 20,
                offset: 0,
            }),
        );
        expect(page.items[0]).toMatchObject({
            id: 'review-1',
            customerId: 'customer-1',
            rating: 5,
        });
        expect(page.total).toBe(1);
    });
});
