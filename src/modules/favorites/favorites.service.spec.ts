import {
    ConflictError,
    NotFoundError,
} from '@/common/exceptions/domain.exception';

import { FavoritesService } from './favorites.service';

const tx = { tag: 'tx' };

describe('FavoritesService', () => {
    const database = {
        transaction: jest.fn((fn: (handle: unknown) => Promise<unknown>) =>
            fn(tx),
        ),
    };
    const favorites = {
        findActiveVehicle: jest.fn(),
        insert: jest.fn(),
        remove: jest.fn(),
        listForUser: jest.fn(),
    };
    let service: FavoritesService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (handle: unknown) => Promise<unknown>) => fn(tx),
        );
        service = new FavoritesService(database as never, favorites);
    });

    it('adds a favorite for an active vehicle', async () => {
        favorites.findActiveVehicle.mockResolvedValue({ id: 'vehicle-1' });
        await expect(service.add('user-1', 'vehicle-1')).resolves.toEqual({
            vehicleId: 'vehicle-1',
        });
        expect(favorites.insert).toHaveBeenCalledWith(
            'user-1',
            'vehicle-1',
            tx,
        );
    });

    it('rejects a missing or inactive vehicle', async () => {
        favorites.findActiveVehicle.mockResolvedValue(undefined);
        await expect(service.add('user-1', 'vehicle-1')).rejects.toBeInstanceOf(
            NotFoundError,
        );
    });

    it('maps duplicate favorites to ConflictError', async () => {
        favorites.findActiveVehicle.mockResolvedValue({ id: 'vehicle-1' });
        favorites.insert.mockRejectedValue({
            cause: {
                code: '23505',
                constraint: 'favorites_user_id_vehicle_id_pk',
            },
        });
        await expect(service.add('user-1', 'vehicle-1')).rejects.toBeInstanceOf(
            ConflictError,
        );
    });

    it('removes an existing favorite', async () => {
        favorites.remove.mockResolvedValue(1);
        await expect(service.remove('user-1', 'vehicle-1')).resolves.toEqual({
            vehicleId: 'vehicle-1',
        });
    });

    it('reports a missing favorite on remove', async () => {
        favorites.remove.mockResolvedValue(0);
        await expect(
            service.remove('user-1', 'vehicle-1'),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});
