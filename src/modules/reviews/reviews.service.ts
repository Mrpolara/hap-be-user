import { Injectable } from '@nestjs/common';

import {
    ConflictError,
    DomainException,
    NotFoundError,
    PersistenceInvariantException,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import {
    postgresCheckViolation,
    postgresUniqueViolation,
} from '@/common/persistence/postgres-error';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import {
    ADMIN_REVIEW_SORT_FIELDS,
    type ListAdminReviewsQueryDto,
} from '@/modules/admin/dto/list-admin-reviews.query.dto';

import { CreateReviewRequestDto } from './dto/create-review.request.dto';
import { UpdateReviewRequestDto } from './dto/update-review.request.dto';
import { toReviewView, type ReviewView } from './review.mapper';
import { ReviewsRepository } from './reviews.repository';

export type AdminReviewListItem = ReviewView & {
    customerId: string;
    hiddenBy: string | null;
};

/*
 * Booking reviews for the trip customer. Create requires a completed booking.
 * Customers may edit rating and comment. There is no delete. An admin hides
 * a row by setting hidden_at; discovery then drops it from the aggregate.
 */
@Injectable()
export class ReviewsService {
    constructor(
        private readonly database: DatabaseTransaction,
        private readonly reviews: ReviewsRepository,
    ) {}

    /*
     * Creates one review after completion. The booking row is locked so status
     * cannot flip under a racing cancel job. Vehicle and customer ids come from
     * the booking, not from the client.
     */
    async create(
        customerId: string,
        bookingId: string,
        body: CreateReviewRequestDto,
    ): Promise<ReviewView> {
        const comment = body.comment?.trim() || null;
        try {
            const row = await this.database.transaction(async (tx) => {
                const booking = await this.reviews.lockBookingForCustomer(
                    bookingId,
                    customerId,
                    tx,
                );
                if (!booking) throw new NotFoundError('Booking not found');
                if (booking.status !== 'completed') {
                    throw new ConflictError(
                        'Review can be created only after trip completion',
                    );
                }
                return this.reviews.insert(
                    {
                        bookingId: booking.id,
                        vehicleId: booking.vehicleId,
                        customerId,
                        rating: body.rating,
                        comment,
                    },
                    tx,
                );
            });
            return toReviewView(row);
        } catch (error) {
            throw this.translateWriteError(error);
        }
    }

    /*
     * Updates rating or comment for the caller review. Missing review is
     * reported as NotFoundError so other customers cannot probe booking ids.
     * A hide is not cleared.
     */
    async update(
        customerId: string,
        bookingId: string,
        body: UpdateReviewRequestDto,
    ): Promise<ReviewView> {
        if (body.rating === undefined && body.comment === undefined) {
            throw new ValidationError(
                'At least one of rating or comment is required',
            );
        }
        const patch: { rating?: number; comment?: string | null } = {};
        if (body.rating !== undefined) patch.rating = body.rating;
        if (body.comment !== undefined) {
            patch.comment = body.comment.trim() || null;
        }
        try {
            const row = await this.database.transaction(async (tx) => {
                const booking = await this.reviews.lockBookingForCustomer(
                    bookingId,
                    customerId,
                    tx,
                );
                if (!booking) throw new NotFoundError('Booking not found');
                if (booking.status !== 'completed') {
                    throw new ConflictError(
                        'Review can be updated only for a completed booking',
                    );
                }
                const updated = await this.reviews.update(
                    bookingId,
                    customerId,
                    patch,
                    tx,
                );
                if (!updated) throw new NotFoundError('Review not found');
                return updated;
            });
            return toReviewView(row);
        } catch (error) {
            throw this.translateWriteError(error);
        }
    }

    /*
     * Admin soft-hide. The review row is locked. A second hide returns the
     * row already hidden. Content stays in the table and leaves discovery.
     * First hide writes an audit_logs row in the same transaction.
     */
    async hide(adminId: string, reviewId: string): Promise<ReviewView> {
        return this.database.transaction(async (tx) => {
            const row = await this.reviews.lockById(reviewId, tx);
            if (!row) throw new NotFoundError('Review not found');
            if (row.hiddenAt) return toReviewView(row);
            const hidden = await this.reviews.markHidden(
                reviewId,
                adminId,
                new Date(),
                tx,
            );
            if (!hidden) throw new PersistenceInvariantException();
            return toReviewView(hidden);
        });
    }

    /*
     * Admin review inbox with list contract. Includes customerId for ops.
     */
    async listForAdmin(
        query: ListAdminReviewsQueryDto,
    ): Promise<AdminListPage<AdminReviewListItem>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_REVIEW_SORT_FIELDS,
            'createdAt',
        );
        const { rows, total } = await this.reviews.listForAdmin({
            vehicleId: query.vehicleId,
            customerId: query.customerId,
            bookingId: query.bookingId,
            hidden: query.hidden,
            rating: query.rating,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(
            rows.map((row) => ({
                ...toReviewView(row),
                customerId: row.customerId,
                hiddenBy: row.hiddenBy,
            })),
            total,
            list.page,
            list.limit,
        );
    }

    /*
     * Unique booking reviews and the eligibility trigger are expected
     * conflicts. Domain errors raised inside the transaction pass through.
     */
    private translateWriteError(error: unknown): Error {
        if (error instanceof DomainException) return error;
        if (
            postgresUniqueViolation(error) === 'vehicle_reviews_booking_id_idx'
        ) {
            return new ConflictError(
                'A review already exists for this booking',
            );
        }
        if (
            postgresCheckViolation(error)?.includes(
                'vehicle_reviews booking eligibility failed',
            )
        ) {
            return new ConflictError('Review requires a completed booking');
        }
        return error instanceof Error
            ? error
            : new Error('Review write failed');
    }
}
