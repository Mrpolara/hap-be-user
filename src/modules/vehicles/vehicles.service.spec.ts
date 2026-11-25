import { NotFoundError } from '@/common/exceptions/domain.exception';

import { VehiclesService } from './vehicles.service';
import type { DiscoveryVehicleRow } from './public-vehicle.mapper';

function storedRow(): DiscoveryVehicleRow {
    return {
        id: '11111111-1111-4111-8111-111111111111',
        owner_id: '22222222-2222-4222-8222-222222222222',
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
        city_id: '33333333-3333-4333-8333-333333333333',
        city_name: 'Ahmedabad',
        city_state: 'Gujarat',
        created_at: new Date('2026-01-03T00:00:00.000Z'),
        storage_key:
            'uat/owners/22222222-2222-4222-8222-222222222222/vehicles/11111111-1111-4111-8111-111111111111/images/44444444-4444-4444-8444-444444444444',
        latitude: '23.022505',
        longitude: '72.571449',
        distance_km: 0.4,
        rating: '4.00',
        rating_count: '1',
        is_favorite: true,
    };
}

describe('VehiclesService discovery SQL', () => {
    const query = jest.fn();
    const pool = { query };
    const storage = { signedVehicleRead: jest.fn() };
    const config = {
        getOrThrow: (key: string) => {
            const values: Record<string, number | string> = {
                DISCOVERY_DEFAULT_RADIUS_KM: 25,
                DISCOVERY_MAX_RADIUS_KM: 100,
                DISCOVERY_MAX_AVAILABILITY_DAYS: 31,
                AUTH_RATE_LIMIT_SECRET: 'c'.repeat(32),
            };
            return values[key];
        },
    };
    const service = new VehiclesService(
        pool as never,
        config as never,
        storage as never,
    );

    beforeEach(() => {
        query.mockReset();
        storage.signedVehicleRead.mockReset();
        storage.signedVehicleRead.mockResolvedValue(
            'https://storage.example/signed',
        );
        query.mockResolvedValue({ rows: [storedRow()] });
    });

    it('keeps earth_distance exact and omits favorites for an anonymous list', async () => {
        const page = await service.list({ lat: 23.022505, lng: 72.571449 });
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('earth_distance'),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.not.stringContaining('favorites'),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('NULL::boolean AS is_favorite'),
            expect.any(Array),
        );
        expect(page.vehicles[0]).toMatchObject({
            latitude: 23.02,
            longitude: 72.57,
            distanceKm: 0.4,
            rating: 4,
            ratingCount: 1,
        });
        expect(page.vehicles[0]).not.toHaveProperty('isFavorite');
        expect(JSON.stringify(page)).not.toContain(storedRow().owner_id);
    });

    it('left-joins favorites only for an authenticated viewer', async () => {
        const page = await service.list(
            {},
            '55555555-5555-4555-8555-555555555555',
        );
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining(
                'LEFT JOIN favorites fav ON fav.vehicle_id = v.id AND fav.user_id',
            ),
            expect.arrayContaining(['55555555-5555-4555-8555-555555555555']),
        );
        expect(page.vehicles[0].isFavorite).toBe(true);
    });

    it('matches the booking and block exclusion ranges and ignores hold_expires_at', async () => {
        const startAt = new Date(Date.now() + 86_400_000).toISOString();
        const endAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
        await service.list({ startAt, endAt });
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining(
                "b.status IN ('pending_payment', 'pending_owner_approval', 'confirmed', 'active')",
            ),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining(
                "tstzrange(b.start_time, b.end_time, '[)') && tstzrange(",
            ),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining(
                "tstzrange(ab.starts_at, ab.ends_at, '[)') && tstzrange(",
            ),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.not.stringContaining('hold_expires_at'),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.not.stringContaining('payment_deadline_at'),
            expect.any(Array),
        );
    });

    it('keeps rating_desc optional and drops hidden reviews from the aggregate', async () => {
        await service.list({ sort: 'rating_desc' });
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('rating::numeric DESC, id DESC'),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('r.hidden_at IS NULL'),
            expect.any(Array),
        );
        expect(query).toHaveBeenCalledWith(
            expect.not.stringContaining('LEFT JOIN favorites'),
            expect.any(Array),
        );
    });

    it('does not find a vehicle outside the active public set', async () => {
        query.mockResolvedValue({ rows: [] });
        await expect(service.findOne(storedRow().id)).rejects.toBeInstanceOf(
            NotFoundError,
        );
    });
});
