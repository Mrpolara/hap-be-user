import type { VehicleReview } from '@/database/types';

export type ReviewView = {
    id: string;
    bookingId: string;
    vehicleId: string;
    rating: number;
    comment: string | null;
    hiddenAt: string | null;
    createdAt: string;
    updatedAt: string;
};

/*
 * Review response. Customer id is omitted so BOLA readers cannot pivot rows.
 */
export function toReviewView(row: VehicleReview): ReviewView {
    return {
        id: row.id,
        bookingId: row.bookingId,
        vehicleId: row.vehicleId,
        rating: row.rating,
        comment: row.comment,
        hiddenAt: row.hiddenAt ? row.hiddenAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}
