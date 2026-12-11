import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    ilike,
    isNotNull,
    isNull,
    or,
    sql,
    type SQL,
} from 'drizzle-orm';

import type { AdminSortOrder } from '@/common/http/admin-list-query.dto';
import { escapeIlike, isUuid } from '@/common/http/admin-list-search';
import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { auditLogs, bookings, vehicleReviews } from '@/database/schema';
import type { Booking, VehicleReview } from '@/database/types';

import type { AdminReviewSortBy } from '@/modules/admin/dto/list-admin-reviews.query.dto';

export type AdminReviewListFilter = {
    vehicleId?: string;
    customerId?: string;
    bookingId?: string;
    hidden?: boolean;
    rating?: number;
    q?: string;
    sortBy: AdminReviewSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

/*
 * Review persistence. Booking locks run before create or update. The database
 * trigger enforces completed-booking eligibility on every insert and update.
 */
@Injectable()
export class ReviewsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}
    async lockBookingForCustomer(
        bookingId: string,
        customerId: string,
        db: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await db
            .select()
            .from(bookings)
            .where(
                and(
                    eq(bookings.id, bookingId),
                    eq(bookings.customerId, customerId),
                ),
            )
            .for('update');
        return row;
    }

    async findByBooking(
        bookingId: string,
        customerId: string,
        db: DrizzleDbOrTx,
    ): Promise<VehicleReview | undefined> {
        const [row] = await db
            .select()
            .from(vehicleReviews)
            .where(
                and(
                    eq(vehicleReviews.bookingId, bookingId),
                    eq(vehicleReviews.customerId, customerId),
                ),
            );
        return row;
    }

    async insert(
        data: {
            bookingId: string;
            vehicleId: string;
            customerId: string;
            rating: number;
            comment?: string | null;
        },
        db: DrizzleDbOrTx,
    ): Promise<VehicleReview> {
        const [row] = await db.insert(vehicleReviews).values(data).returning();
        return row;
    }

    /*
     * Locks the review row before admin hide so a second hide sees hidden_at.
     */
    async lockById(
        id: string,
        db: DrizzleDbOrTx,
    ): Promise<VehicleReview | undefined> {
        const [row] = await db
            .select()
            .from(vehicleReviews)
            .where(eq(vehicleReviews.id, id))
            .for('update');
        return row;
    }

    /*
     * Sets the hide pair only while the row is still visible. A concurrent
     * hide that already committed returns no row. Writes audit in the same tx.
     */
    async markHidden(
        id: string,
        hiddenBy: string,
        hiddenAt: Date,
        db: DrizzleDbOrTx,
    ): Promise<VehicleReview | undefined> {
        const [row] = await db
            .update(vehicleReviews)
            .set({ hiddenAt, hiddenBy })
            .where(
                and(
                    eq(vehicleReviews.id, id),
                    sql`${vehicleReviews.hiddenAt} IS NULL`,
                ),
            )
            .returning();
        if (!row) return undefined;
        await db.insert(auditLogs).values({
            actorId: hiddenBy,
            action: 'vehicle_review.hidden',
            entityType: 'vehicle_review',
            entityId: id,
            metadata: null,
        });
        return row;
    }

    /*
     * Admin review inbox with search, whitelist sort, filters, and totals.
     */
    async listForAdmin(
        filter: AdminReviewListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: VehicleReview[]; total: number }> {
        const where = this.adminListWhere(filter);
        const order = this.adminOrderBy(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count() })
            .from(vehicleReviews)
            .where(where);
        const rows = await db
            .select()
            .from(vehicleReviews)
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows,
            total: Number(totalRow?.total ?? 0),
        };
    }

    private adminListWhere(filter: AdminReviewListFilter): SQL | undefined {
        const parts: SQL[] = [];
        if (filter.vehicleId) {
            parts.push(eq(vehicleReviews.vehicleId, filter.vehicleId));
        }
        if (filter.customerId) {
            parts.push(eq(vehicleReviews.customerId, filter.customerId));
        }
        if (filter.bookingId) {
            parts.push(eq(vehicleReviews.bookingId, filter.bookingId));
        }
        if (filter.rating !== undefined) {
            parts.push(eq(vehicleReviews.rating, filter.rating));
        }
        if (filter.hidden === true) {
            parts.push(isNotNull(vehicleReviews.hiddenAt));
        } else if (filter.hidden === false) {
            parts.push(isNull(vehicleReviews.hiddenAt));
        }
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [ilike(vehicleReviews.comment, pattern)];
            if (isUuid(filter.q)) {
                searchParts.unshift(
                    eq(vehicleReviews.id, filter.q),
                    eq(vehicleReviews.bookingId, filter.q),
                    eq(vehicleReviews.vehicleId, filter.q),
                    eq(vehicleReviews.customerId, filter.q),
                );
            }
            parts.push(or(...searchParts)!);
        }
        return parts.length > 0 ? and(...parts) : undefined;
    }

    private adminOrderBy(
        sortBy: AdminReviewSortBy,
        sortOrder: AdminSortOrder,
    ) {
        const column = {
            createdAt: vehicleReviews.createdAt,
            updatedAt: vehicleReviews.updatedAt,
            rating: vehicleReviews.rating,
            hiddenAt: vehicleReviews.hiddenAt,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(vehicleReviews.id)] as const;
    }

    async update(
        bookingId: string,
        customerId: string,
        patch: { rating?: number; comment?: string | null },
        db: DrizzleDbOrTx,
    ): Promise<VehicleReview | undefined> {
        const [row] = await db
            .update(vehicleReviews)
            .set(patch)
            .where(
                and(
                    eq(vehicleReviews.bookingId, bookingId),
                    eq(vehicleReviews.customerId, customerId),
                ),
            )
            .returning();
        return row;
    }
}
