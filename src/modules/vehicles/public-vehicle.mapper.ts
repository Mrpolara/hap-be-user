import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';

import { coarsePublicCoordinate } from './public-coordinates';

/*
 * Public discovery row before the HTTP mapper runs.
 * latitude and longitude are the stored numeric text. ownerId is used only
 * to sign the existing object key and must not appear on the view.
 */
export type DiscoveryVehicleRow = {
    id: string;
    owner_id: string;
    brand: string;
    model: string;
    manufacturing_year: number;
    seating_capacity: number;
    color: string;
    daily_rate: string;
    security_deposit: string;
    vehicle_type: string;
    transmission: string;
    fuel_type: string;
    area: string;
    city_id: string;
    city_name: string;
    city_state: string;
    created_at: Date;
    storage_key: string | null;
    latitude: string;
    longitude: string;
    distance_km: number | null;
    rating: string;
    rating_count: string;
    is_favorite: boolean | null;
};

/*
 * Anonymous and authenticated discovery share this shape.
 * isFavorite is added only for an authenticated viewer.
 */
export type PublicVehicleView = {
    id: string;
    brand: string;
    model: string;
    manufacturingYear: number;
    seatingCapacity: number;
    color: string;
    vehicleType: string;
    transmission: string;
    fuelType: string;
    dailyRate: string;
    securityDeposit: string;
    area: string;
    city: { id: string; name: string; state: string };
    imageUrl: string | null;
    distanceKm: number | null;
    latitude: number;
    longitude: number;
    rating: number;
    ratingCount: number;
    createdAt: Date;
    isFavorite?: boolean;
};

/*
 * Publishes the coarse grid and the rating aggregate.
 * includeFavorite is true only after a valid access token. A false favorite
 * is still a favorite field, so anonymous responses omit the key entirely.
 */
export function toPublicVehicleView(
    row: DiscoveryVehicleRow,
    options: { imageUrl: string | null; includeFavorite: boolean },
): PublicVehicleView {
    const latitude = coarsePublicCoordinate(row.latitude);
    const longitude = coarsePublicCoordinate(row.longitude);
    if (latitude === null || longitude === null) {
        throw new PersistenceInvariantException();
    }
    const view: PublicVehicleView = {
        id: row.id,
        brand: row.brand,
        model: row.model,
        manufacturingYear: row.manufacturing_year,
        seatingCapacity: row.seating_capacity,
        color: row.color,
        vehicleType: row.vehicle_type,
        transmission: row.transmission,
        fuelType: row.fuel_type,
        dailyRate: row.daily_rate,
        securityDeposit: row.security_deposit,
        area: row.area,
        city: {
            id: row.city_id,
            name: row.city_name,
            state: row.city_state,
        },
        imageUrl: options.imageUrl,
        distanceKm: row.distance_km,
        latitude,
        longitude,
        rating: Number(row.rating),
        ratingCount: Number(row.rating_count),
        createdAt: row.created_at,
    };
    if (options.includeFavorite) view.isFavorite = row.is_favorite === true;
    return view;
}
