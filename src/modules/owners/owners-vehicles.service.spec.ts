import {
    ConflictError,
    PersistenceInvariantException,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import type { Vehicle } from '@/database/types';

import { OwnersVehiclesService } from './owners-vehicles.service';

const KEY = 'd'.repeat(64);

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
        status: 'active',
        color: 'Blue',
        dailyRate: '100.00',
        securityDeposit: '0.00',
        latitude: '20.000000',
        longitude: '70.000000',
        commercialUse: false,
        submittedAt: new Date('2026-01-01T00:00:00.000Z'),
        reviewedAt: new Date('2026-01-02T00:00:00.000Z'),
        reviewedBy: 'admin-1',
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

describe('OwnersVehiclesService', () => {
    const tx = { tag: 'tx' };
    const repository = {
        listByOwner: jest.fn(),
        artifactsFor: jest.fn(),
        findOwned: jest.fn(),
        lockOwned: jest.fn(),
        create: jest.fn(),
        updateOwned: jest.fn(),
        nextImageSortOrder: jest.fn(),
        clearPrimaryImages: jest.fn(),
        insertImage: jest.fn(),
        insertDocument: jest.fn(),
        requiredDocumentTypes: jest.fn(),
        createBlock: jest.fn(),
    };
    const storage = {
        validateVehicleObject: jest.fn(),
        issueVehicleUpload: jest.fn(),
    };
    const bookings = { inventoryOverlap: jest.fn() };
    let service: OwnersVehiclesService;

    beforeEach(() => {
        jest.resetAllMocks();
        repository.artifactsFor.mockResolvedValue({
            images: [],
            documents: [],
            features: [],
        });
        repository.requiredDocumentTypes.mockResolvedValue({
            privateTypes: ['rc', 'insurance', 'puc'],
            commercialTypes: ['rc', 'insurance', 'puc', 'commercial_permit'],
        });
        bookings.inventoryOverlap.mockResolvedValue(false);
        repository.updateOwned.mockImplementation(
            (_id: string, _ownerId: string, patch: Partial<Vehicle>) =>
                Promise.resolve({
                    ...sampleVehicle(),
                    ...patch,
                }),
        );
        service = new OwnersVehiclesService(
            repository as never,
            storage as never,
            {
                transaction: (fn: (handle: unknown) => Promise<unknown>) =>
                    fn(tx),
            } as never,
            { getOrThrow: () => KEY } as never,
            bookings as never,
        );
    });

    it('lists only the owner id it was given', async () => {
        repository.listByOwner.mockResolvedValue([
            sampleVehicle({ ownerId: 'owner-1' }),
        ]);
        const rows = await service.list('owner-1');
        expect(repository.listByOwner).toHaveBeenCalledWith('owner-1');
        expect(rows.map((row) => row.ownerId)).toEqual(['owner-1']);
        expect(rows[0].documents).toEqual([]);
    });

    it('re-enters review in one update when registration changes on an approved vehicle', async () => {
        repository.lockOwned.mockResolvedValue(sampleVehicle());
        await service.update('owner-1', 'veh-1', {
            registrationNumber: 'GJ01AA0002',
        });
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'inactive' }),
        );
        await service.update('owner-1', 'veh-1', {
            registrationNumber: 'GJ01AA0004',
        });
        expect(repository.updateOwned).toHaveBeenCalledTimes(2);
        expect(repository.updateOwned).toHaveBeenNthCalledWith(
            1,
            'veh-1',
            'owner-1',
            expect.objectContaining({
                registrationNumber: 'GJ01AA0002',
                status: 'pending_verification',
                reviewedBy: null,
            }),
            tx,
        );
        expect(repository.updateOwned).toHaveBeenNthCalledWith(
            2,
            'veh-1',
            'owner-1',
            expect.objectContaining({
                registrationNumber: 'GJ01AA0004',
                status: 'pending_verification',
            }),
            tx,
        );
    });

    it('keeps rate, location, and draft registration edits on the current status', async () => {
        repository.lockOwned.mockResolvedValue(sampleVehicle());
        await service.update('owner-1', 'veh-1', { dailyRate: '150.00' });
        await service.update('owner-1', 'veh-1', { latitude: 21 });
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'draft' }),
        );
        await service.update('owner-1', 'veh-1', {
            registrationNumber: 'GJ01AA0003',
        });
        const patches = repository.updateOwned.mock.calls.map(
            (call: [string, string, Partial<Vehicle>]) => call[2],
        );
        expect(patches[0].status).toBeUndefined();
        expect(patches[0].dailyRate).toBe('150.00');
        expect(patches[1].status).toBeUndefined();
        expect(patches[1].latitude).toBe('21');
        expect(patches[2].status).toBeUndefined();
    });

    it('re-enters review when commercial use changes and refuses edits during review', async () => {
        repository.lockOwned.mockResolvedValue(sampleVehicle());
        await service.update('owner-1', 'veh-1', { commercialUse: true });
        const commercialPatch = repository.updateOwned.mock.calls[0] as [
            string,
            string,
            Partial<Vehicle>,
        ];
        expect(commercialPatch[2]).toEqual(
            expect.objectContaining({
                commercialUse: true,
                status: 'pending_verification',
            }),
        );
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'pending_verification' }),
        );
        await expect(
            service.update('owner-1', 'veh-1', { color: 'Red' }),
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('encrypts a new document and re-enters review on an approved vehicle', async () => {
        repository.findOwned.mockResolvedValue(sampleVehicle());
        repository.lockOwned.mockResolvedValue(sampleVehicle());
        repository.insertDocument.mockImplementation(
            (data: {
                vehicleId: string;
                documentType: 'rc';
                documentNumber: string | null;
                storageKey: string;
            }) =>
                Promise.resolve({
                    outcome: 'created' as const,
                    document: {
                        id: 'doc-1',
                        vehicleId: data.vehicleId,
                        documentType: data.documentType,
                        documentNumber: data.documentNumber,
                        storageKey: data.storageKey,
                        status: 'pending' as const,
                        rejectionReason: null,
                        verifiedAt: null,
                        reviewedAt: null,
                        expiresAt: null,
                        createdAt: new Date('2026-01-03T00:00:00.000Z'),
                        updatedAt: new Date('2026-01-03T00:00:00.000Z'),
                    },
                }),
        );
        const document = await service.addDocument('owner-1', 'veh-1', {
            documentType: 'rc',
            storageKey: 'uat/owners/owner-1/vehicles/veh-1/documents/key',
            documentNumber: 'RC1234567890',
        });
        const storedCall = repository.insertDocument.mock.calls[0] as [
            { documentNumber: string },
            unknown,
        ];
        expect(storedCall[0].documentNumber.startsWith('v1:')).toBe(true);
        expect(storedCall[0].documentNumber).not.toContain('1234567890');
        expect(storedCall[1]).toBe(tx);
        expect(repository.updateOwned).toHaveBeenCalledWith(
            'veh-1',
            'owner-1',
            expect.objectContaining({ status: 'pending_verification' }),
            tx,
        );
        expect(document.documentNumber).toBe('RC**********');
        expect(JSON.stringify(document)).not.toContain('v1:');
    });

    it('returns a conflict for a live document instead of a driver error', async () => {
        repository.findOwned.mockResolvedValue(sampleVehicle());
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'draft' }),
        );
        repository.insertDocument.mockResolvedValue({ outcome: 'conflict' });
        await expect(
            service.addDocument('owner-1', 'veh-1', {
                documentType: 'rc',
                storageKey: 'uat/owners/owner-1/vehicles/veh-1/documents/key',
            }),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(repository.updateOwned).not.toHaveBeenCalled();
    });

    it('assigns the repository sort order and does not re-enter review for an image', async () => {
        repository.findOwned.mockResolvedValue(sampleVehicle());
        repository.lockOwned.mockResolvedValue(sampleVehicle());
        repository.nextImageSortOrder.mockResolvedValue(1);
        repository.insertImage.mockImplementation(
            (data: {
                vehicleId: string;
                storageKey: string;
                isPrimary: boolean;
                sortOrder: number;
            }) =>
                Promise.resolve({
                    id: 'img-2',
                    createdAt: new Date('2026-01-04T00:00:00.000Z'),
                    ...data,
                }),
        );
        const image = await service.addImage(
            'owner-1',
            'veh-1',
            'uat/owners/owner-1/vehicles/veh-1/images/key',
            false,
        );
        expect(image.sortOrder).toBe(1);
        expect(repository.updateOwned).not.toHaveBeenCalled();
    });

    it('maps a duplicate registration to a conflict', async () => {
        repository.create.mockRejectedValue({
            code: '23505',
            constraint: 'vehicles_registration_number_normalized_idx',
        });
        await expect(
            service.create('owner-1', {
                brand: 'HAP',
                model: 'One',
                registrationNumber: 'GJ01AA0001',
                manufacturingYear: 2024,
                seatingCapacity: 2,
                color: 'Blue',
                dailyRate: '100.00',
                latitude: 20,
                longitude: 70,
                commercialUse: false,
                vehicleType: 'bike',
                transmission: 'manual',
                fuelType: 'petrol',
                area: 'Area',
                cityId: 'city-1',
            }),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('reactivates an inactive vehicle only when the configured packet is present', async () => {
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'inactive' }),
        );
        repository.artifactsFor.mockResolvedValue({
            images: [],
            documents: [],
            features: [],
        });
        await expect(
            service.setStatus('owner-1', 'veh-1', 'active'),
        ).rejects.toBeInstanceOf(ValidationError);
        expect(repository.updateOwned).not.toHaveBeenCalled();
        repository.artifactsFor.mockResolvedValue({
            images: [{ isPrimary: true }],
            documents: [
                {
                    documentType: 'rc',
                    status: 'pending',
                    expiresAt: null,
                    documentNumber: null,
                    vehicleId: 'veh-1',
                },
                {
                    documentType: 'insurance',
                    status: 'pending',
                    expiresAt: null,
                    documentNumber: null,
                    vehicleId: 'veh-1',
                },
                {
                    documentType: 'puc',
                    status: 'pending',
                    expiresAt: null,
                    documentNumber: null,
                    vehicleId: 'veh-1',
                },
            ],
            features: [],
        });
        await service.setStatus('owner-1', 'veh-1', 'active');
        expect(repository.updateOwned).toHaveBeenCalledWith(
            'veh-1',
            'owner-1',
            { status: 'active' },
            tx,
        );
    });

    it('submits against the configured list for private and commercial vehicles', async () => {
        repository.requiredDocumentTypes.mockResolvedValue({
            privateTypes: ['rc'],
            commercialTypes: ['rc'],
        });
        repository.artifactsFor.mockResolvedValue({
            images: [{ isPrimary: true }],
            documents: [
                {
                    documentType: 'rc',
                    status: 'pending',
                    expiresAt: null,
                    documentNumber: null,
                    vehicleId: 'veh-1',
                },
            ],
            features: [],
        });
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'draft', commercialUse: false }),
        );
        await service.submit('owner-1', 'veh-1');
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'draft', commercialUse: true }),
        );
        await service.submit('owner-1', 'veh-1');
        expect(repository.updateOwned).toHaveBeenCalledTimes(2);
        repository.updateOwned.mockClear();
        repository.requiredDocumentTypes.mockResolvedValue({
            privateTypes: ['insurance'],
            commercialTypes: ['rc'],
        });
        repository.lockOwned.mockResolvedValue(
            sampleVehicle({ status: 'draft', commercialUse: false }),
        );
        await expect(service.submit('owner-1', 'veh-1')).rejects.toBeInstanceOf(
            ValidationError,
        );
        expect(repository.updateOwned).not.toHaveBeenCalled();
    });

    it('maps a non-error persistence failure to PersistenceInvariantException', async () => {
        repository.create.mockRejectedValue({ code: '08000' });
        await expect(
            service.create('owner-1', {
                brand: 'HAP',
                model: 'One',
                registrationNumber: 'GJ01AA0001',
                manufacturingYear: 2024,
                seatingCapacity: 2,
                color: 'Blue',
                dailyRate: '100.00',
                latitude: 20,
                longitude: 70,
                commercialUse: false,
                vehicleType: 'bike',
                transmission: 'manual',
                fuelType: 'petrol',
                area: 'Area',
                cityId: 'city-1',
            }),
        ).rejects.toBeInstanceOf(PersistenceInvariantException);
    });

    it('locks the vehicle and rejects a block that overlaps held inventory', async () => {
        repository.lockOwned.mockResolvedValue(sampleVehicle());
        bookings.inventoryOverlap.mockResolvedValue(true);
        await expect(
            service.createBlock(
                'owner-1',
                'veh-1',
                '2026-12-01T00:00:00.000Z',
                '2026-12-03T00:00:00.000Z',
            ),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(repository.lockOwned).toHaveBeenCalledWith(
            'veh-1',
            'owner-1',
            tx,
        );
        expect(bookings.inventoryOverlap).toHaveBeenCalledWith(
            'veh-1',
            new Date('2026-12-01T00:00:00.000Z'),
            new Date('2026-12-03T00:00:00.000Z'),
            tx,
        );
        expect(repository.createBlock).not.toHaveBeenCalled();
    });
});
