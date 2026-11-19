import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';

import {
    toPublicVehicleView,
    type DiscoveryVehicleRow,
} from './public-vehicle.mapper';

function row(
    overrides: Partial<DiscoveryVehicleRow> = {},
): DiscoveryVehicleRow {
    return {
        id: 'veh-1',
        owner_id: 'owner-1',
        brand: 'Hero',
        model: 'Splendor',
        manufacturing_year: 2024,
        seating_capacity: 2,
        color: 'Red',
        daily_rate: '500.00',
        security_deposit: '0.00',
        vehicle_type: 'bike',
        transmission: 'manual',
        fuel_type: 'petrol',
        area: 'Navrangpura',
        city_id: 'city-1',
        city_name: 'Ahmedabad',
        city_state: 'Gujarat',
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        storage_key: null,
        latitude: '23.022505',
        longitude: '72.571449',
        distance_km: 0,
        rating: '4.50',
        rating_count: '2',
        is_favorite: true,
        ...overrides,
    };
}

describe('toPublicVehicleView', () => {
    it('omits favorite fields for an anonymous viewer and coarsens coordinates', () => {
        const view = toPublicVehicleView(row(), {
            imageUrl: null,
            includeFavorite: false,
        });
        expect(view).toMatchObject({
            latitude: 23.02,
            longitude: 72.57,
            rating: 4.5,
            ratingCount: 2,
            distanceKm: 0,
        });
        expect(view).not.toHaveProperty('isFavorite');
        expect(view).not.toHaveProperty('ownerId');
        expect(view).not.toHaveProperty('owner_id');
        expect(JSON.stringify(view)).not.toContain('owner-1');
        expect(view.latitude).not.toBe(23.022505);
    });

    it('sets isFavorite only for an authenticated viewer', () => {
        expect(
            toPublicVehicleView(row({ is_favorite: false }), {
                imageUrl: 'https://storage.example/object',
                includeFavorite: true,
            }).isFavorite,
        ).toBe(false);
        expect(
            toPublicVehicleView(row(), {
                imageUrl: null,
                includeFavorite: true,
            }).isFavorite,
        ).toBe(true);
    });

    it('refuses a discovery row whose coordinates are not decimal', () => {
        expect(() =>
            toPublicVehicleView(row({ latitude: 'bad' }), {
                imageUrl: null,
                includeFavorite: false,
            }),
        ).toThrow(PersistenceInvariantException);
    });
});
