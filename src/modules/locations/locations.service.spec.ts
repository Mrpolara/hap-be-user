import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { LocationCatalog } from './location-catalog';
import { LocationsService } from './locations.service';

describe('LocationsService', () => {
    const locations = {
        findByIdentity: jest.fn(),
        insert: jest.fn(),
        activate: jest.fn(),
    };

    beforeEach(() => {
        jest.resetAllMocks();
    });

    it('saves Ahmedabad from the catalog and returns the stored id', async () => {
        const service = new LocationsService(
            new LocationCatalog(),
            locations as never,
        );
        locations.findByIdentity.mockResolvedValue(undefined);
        locations.insert.mockResolvedValue({
            id: 'city-1',
            name: 'Ahmedabad',
            state: 'Gujarat',
            country: 'India',
            countryCode: 'IN',
            latitude: '23.025790',
            longitude: '72.587270',
            isActive: true,
        });
        await expect(
            service.resolve({
                countryCode: 'in',
                stateCode: 'gj',
                city: 'ahmedabad',
            }),
        ).resolves.toMatchObject({
            id: 'city-1',
            name: 'Ahmedabad',
            state: 'Gujarat',
            countryCode: 'IN',
        });
        expect(locations.insert).toHaveBeenCalledWith(
            expect.objectContaining({
                name: 'Ahmedabad',
                state: 'Gujarat',
                countryCode: 'IN',
                slug: 'in-gj-ahmedabad',
            }),
        );
    });

    it('rejects a city the catalog does not contain', async () => {
        const service = new LocationsService(
            new LocationCatalog(),
            locations as never,
        );
        await expect(
            service.resolve({
                countryCode: 'IN',
                stateCode: 'GJ',
                city: 'Not A Real City',
            }),
        ).rejects.toBeInstanceOf(NotFoundError);
        expect(locations.insert).not.toHaveBeenCalled();
    });

    it('rejects a catalog city that has no coordinates', async () => {
        const catalog = {
            findCity: jest.fn().mockReturnValue({
                name: 'Nowhere',
                stateName: 'Gujarat',
                stateCode: 'GJ',
                countryName: 'India',
                countryCode: 'IN',
                latitude: '',
                longitude: '',
            }),
        };
        const service = new LocationsService(
            catalog as never,
            locations as never,
        );
        await expect(
            service.resolve({
                countryCode: 'IN',
                stateCode: 'GJ',
                city: 'Nowhere',
            }),
        ).rejects.toBeInstanceOf(ValidationError);
    });
});
