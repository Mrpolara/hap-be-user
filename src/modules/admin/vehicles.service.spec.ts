import {
    ConflictError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import type { Vehicle } from '@/database/types';

import { VehiclesService } from './vehicles.service';

const KEY = 'e'.repeat(64);

function sampleVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
    return {
        id: 'veh-1',
        ownerId: 'owner-1',
        brand: 'HAP',
        model: 'One',
        registrationNumber: 'GJ01AA0001',
        registrationNumberNormalized: 'GJ01AA0001',
        manufacturingYear: 2024,
        seatingCapacity: 2,
        status: 'pending_verification',
        color: 'Blue',
        dailyRate: '100.00',
        securityDeposit: '0.00',
        latitude: '20.000000',
        longitude: '70.000000',
        commercialUse: true,
        submittedAt: new Date('2026-01-01T00:00:00.000Z'),
        reviewedAt: null,
        reviewedBy: null,
        rejectionReason: null,
        vehicleType: 'bike',
        transmission: 'manual',
        fuelType: 'petrol',
        area: 'Area',
        cityId: 'city-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        ...overrides,
    };
}

describe('Admin VehiclesService', () => {
    const repository = {
        lockById: jest.fn(),
        findById: jest.fn(),
        artifactsFor: jest.fn(),
        availabilityBlocks: jest.fn(),
        forceInactive: jest.fn(),
        requiredDocumentTypes: jest.fn(),
        review: jest.fn(),
        list: jest.fn(),
    };
    let service: VehiclesService;

    beforeEach(() => {
        jest.resetAllMocks();
        service = new VehiclesService(
            repository as never,
            {
                transaction: (fn: (handle: unknown) => Promise<unknown>) =>
                    fn('tx'),
            } as never,
            { getOrThrow: () => KEY } as never,
        );
    });

    it('lists the pending review queue with pagination when status is omitted', async () => {
        repository.list.mockResolvedValue({
            rows: [sampleVehicle()],
            total: 1,
        });
        repository.artifactsFor.mockResolvedValue({
            images: [],
            documents: [],
            features: [],
        });
        const page = await service.list({});
        expect(repository.list).toHaveBeenCalledWith(
            expect.objectContaining({
                statuses: ['pending_verification'],
                sortBy: 'submittedAt',
                sortOrder: 'desc',
                limit: 20,
                offset: 0,
            }),
        );
        expect(page).toMatchObject({
            page: 1,
            limit: 20,
            total: 1,
        });
        expect(page.items).toHaveLength(1);
        expect(page.items[0].id).toBe('veh-1');
    });

    it('does not approve or write an audit when the configured packet is incomplete', async () => {
        repository.lockById.mockResolvedValue(sampleVehicle());
        repository.artifactsFor.mockResolvedValue({
            images: [{ isPrimary: true, vehicleId: 'veh-1' }],
            documents: [],
            features: [],
        });
        repository.requiredDocumentTypes.mockResolvedValue({
            privateTypes: ['rc'],
            commercialTypes: ['rc'],
        });
        await expect(
            service.approve('admin-1', 'veh-1'),
        ).rejects.toBeInstanceOf(ValidationError);
        expect(repository.review).not.toHaveBeenCalled();
    });

    it('approves a commercial vehicle against the configured list and masks numbers', async () => {
        const stored = 'RC1234567890';
        repository.lockById.mockResolvedValue(sampleVehicle());
        repository.requiredDocumentTypes.mockResolvedValue({
            privateTypes: ['insurance'],
            commercialTypes: ['rc'],
        });
        repository.artifactsFor.mockResolvedValue({
            images: [
                {
                    id: 'img-1',
                    vehicleId: 'veh-1',
                    storageKey: 'key',
                    sortOrder: 0,
                    isPrimary: true,
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                },
            ],
            documents: [
                {
                    id: 'doc-1',
                    vehicleId: 'veh-1',
                    documentType: 'rc',
                    documentNumber: stored,
                    storageKey: 'doc-key',
                    status: 'pending',
                    rejectionReason: null,
                    verifiedAt: null,
                    reviewedAt: null,
                    expiresAt: null,
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
                },
            ],
            features: [],
        });
        repository.review.mockResolvedValue(
            sampleVehicle({ status: 'active', reviewedBy: 'admin-1' }),
        );
        const view = await service.approve('admin-1', 'veh-1');
        expect(repository.review).toHaveBeenCalledWith(
            'admin-1',
            'veh-1',
            'active',
            null,
            'tx',
        );
        expect(view.status).toBe('active');
        expect(view.documents[0].documentNumber).toBe('RC**********');
        expect(JSON.stringify(view)).not.toContain(stored);
    });

    it('returns detail with availability blocks', async () => {
        repository.findById.mockResolvedValue(
            sampleVehicle({ status: 'active' }),
        );
        repository.artifactsFor.mockResolvedValue({
            images: [],
            documents: [],
            features: [],
        });
        repository.availabilityBlocks.mockResolvedValue([
            {
                id: 'block-1',
                vehicleId: 'veh-1',
                startsAt: new Date(),
                endsAt: new Date(),
                reason: 'service',
                createdBy: 'owner-1',
                createdAt: new Date(),
            },
        ]);
        const detail = await service.get('veh-1');
        expect(detail.availabilityBlocks).toHaveLength(1);
        expect(detail.status).toBe('active');
    });

    it('refuses force-inactive on pending_verification', async () => {
        repository.lockById.mockResolvedValue(sampleVehicle());
        await expect(
            service.forceInactive('admin-1', 'veh-1'),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(repository.forceInactive).not.toHaveBeenCalled();
    });

    it('requires a rejection reason and rejects a pending vehicle', async () => {
        await expect(
            service.reject('admin-1', 'veh-1'),
        ).rejects.toBeInstanceOf(ValidationError);
        expect(repository.review).not.toHaveBeenCalled();

        repository.review.mockResolvedValue(
            sampleVehicle({
                status: 'rejected',
                rejectionReason: 'incomplete docs',
                reviewedBy: 'admin-1',
            }),
        );
        repository.artifactsFor.mockResolvedValue({
            images: [],
            documents: [],
            features: [],
        });
        const view = await service.reject(
            'admin-1',
            'veh-1',
            'incomplete docs',
        );
        expect(repository.review).toHaveBeenCalledWith(
            'admin-1',
            'veh-1',
            'rejected',
            'incomplete docs',
            'tx',
        );
        expect(view.status).toBe('rejected');
    });

    it('force-inactivates an active vehicle with availability blocks', async () => {
        repository.lockById.mockResolvedValue(
            sampleVehicle({ status: 'active' }),
        );
        repository.forceInactive.mockResolvedValue(
            sampleVehicle({ status: 'inactive' }),
        );
        repository.artifactsFor.mockResolvedValue({
            images: [],
            documents: [],
            features: [],
        });
        repository.availabilityBlocks.mockResolvedValue([]);
        const detail = await service.forceInactive(
            'admin-1',
            'veh-1',
            'safety hold',
        );
        expect(repository.forceInactive).toHaveBeenCalledWith(
            'admin-1',
            'veh-1',
            'safety hold',
            ['active', 'inactive', 'rejected', 'draft'],
            'tx',
        );
        expect(detail.status).toBe('inactive');
        expect(detail.availabilityBlocks).toEqual([]);
    });
});
