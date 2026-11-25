import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import { bookings, vehicleReviews } from '@/database/schema';
import type { Booking, VehicleReview } from '@/database/types';

/*
 * Review persistence. Booking locks run before create or update. The database
 * trigger enforces completed-booking eligibility on every insert and update.
 */
@Injectable()
export class ReviewsRepository {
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
     * hide that already committed returns no row.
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
        return row;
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
