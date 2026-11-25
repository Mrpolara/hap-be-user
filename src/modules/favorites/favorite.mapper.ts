import type { FavoriteListRow } from './favorites.repository';

export type FavoriteListItemView = {
    vehicleId: string;
    favoritedAt: string;
    vehicle: {
        id: string;
        brand: string;
        model: string;
        dailyRate: string;
        vehicleType: string;
        status: string;
    };
};

/*
 * Stable favorites list shape for the customer app. Coordinates and owner ids
 * stay off this payload.
 */
export function toFavoriteListItemView(
    row: FavoriteListRow,
): FavoriteListItemView {
    return {
        vehicleId: row.vehicleId,
        favoritedAt: row.createdAt.toISOString(),
        vehicle: {
            id: row.vehicleId,
            brand: row.brand,
            model: row.model,
            dailyRate: row.dailyRate,
            vehicleType: row.vehicleType,
            status: row.vehicleStatus,
        },
    };
}
