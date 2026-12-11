import { NotFoundError } from '@/common/exceptions/domain.exception';

import { AdminAccountsService } from './accounts.service';

const user = {
    id: '11111111-1111-4111-8111-111111111111',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phoneE164: '+919876543210',
    email: null,
    status: 'active' as const,
    suspendedReason: null,
    suspendedAt: null,
    profilePicture: null,
    language: null,
    phoneVerifiedAt: new Date(),
    emailVerifiedAt: null,
    deletedAt: null,
    lawfulHoldReason: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('AdminAccountsService', () => {
    const accounts = {
        listCustomers: jest.fn(),
        listOwners: jest.fn(),
        findUserById: jest.fn(),
        findRoles: jest.fn(),
        findOwnerProfile: jest.fn(),
        lockOwnerProfile: jest.fn(),
        updateOwnerVerification: jest.fn(),
        kycSummary: jest.fn(),
        bookingCountForCustomer: jest.fn(),
        recentBookingsForCustomer: jest.fn(),
        vehicleCountForOwner: jest.fn(),
        vehiclesForOwner: jest.fn(),
    };
    const database = {
        transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
            fn({}),
        ),
    };
    const logger = { info: jest.fn() };
    let service: AdminAccountsService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (tx: unknown) => Promise<unknown>) => fn({}),
        );
        service = new AdminAccountsService(
            accounts as never,
            database as never,
            logger as never,
        );
    });

    it('lists customers with default paging and loads KYC plus booking counts', async () => {
        accounts.listCustomers.mockResolvedValue({
            rows: [{ user, roles: ['customer'] }],
            total: 1,
        });
        accounts.kycSummary.mockResolvedValue([
            {
                documentType: 'driving_license',
                status: 'verified',
                reviewedAt: null,
                verifiedAt: null,
            },
        ]);
        accounts.bookingCountForCustomer.mockResolvedValue(3);
        const page = await service.listCustomers({});
        expect(accounts.listCustomers).toHaveBeenCalledWith(
            expect.objectContaining({
                sortBy: 'createdAt',
                sortOrder: 'desc',
                limit: 20,
                offset: 0,
            }),
        );
        expect(page.total).toBe(1);
        expect(page.items[0]).toMatchObject({
            id: user.id,
            bookingCount: 3,
            roles: ['customer'],
        });
        expect(page.items[0].kycSummary).toHaveLength(1);
    });

    it('rejects a user without the customer role on detail', async () => {
        accounts.findUserById.mockResolvedValue(user);
        accounts.findRoles.mockResolvedValue(['owner']);
        await expect(service.getCustomer(user.id)).rejects.toBeInstanceOf(
            NotFoundError,
        );
    });

    it('lists owners with default paging and vehicle counts', async () => {
        accounts.listOwners.mockResolvedValue({
            rows: [
                {
                    user,
                    roles: ['owner'],
                    displayName: 'Ada Fleet',
                    verificationStatus: 'pending',
                    payoutAccountPresent: false,
                },
            ],
            total: 1,
        });
        accounts.kycSummary.mockResolvedValue([]);
        accounts.vehicleCountForOwner.mockResolvedValue(2);
        const page = await service.listOwners({});
        expect(accounts.listOwners).toHaveBeenCalledWith(
            expect.objectContaining({
                sortBy: 'createdAt',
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
        expect(page.items[0]).toMatchObject({
            id: user.id,
            displayName: 'Ada Fleet',
            vehicleCount: 2,
            payoutAccountPresent: false,
        });
        expect(page.items[0]).not.toHaveProperty('payoutAccountRef');
    });

    it('returns owner detail without exposing payout ref', async () => {
        accounts.findUserById.mockResolvedValue(user);
        accounts.findRoles.mockResolvedValue(['owner', 'customer']);
        accounts.findOwnerProfile.mockResolvedValue({
            displayName: 'Ada Fleet',
            verificationStatus: 'verified',
            payoutAccountPresent: true,
            verifiedAt: new Date('2026-02-01T00:00:00.000Z'),
        });
        accounts.kycSummary.mockResolvedValue([]);
        accounts.vehicleCountForOwner.mockResolvedValue(2);
        accounts.vehiclesForOwner.mockResolvedValue([
            {
                id: 'vehicle-1',
                brand: 'Honda',
                model: 'Activa',
                status: 'active',
                vehicleType: 'moped',
                createdAt: new Date(),
            },
        ]);
        const detail = await service.getOwner(user.id);
        expect(detail.payoutAccountPresent).toBe(true);
        expect(detail).not.toHaveProperty('payoutAccountRef');
        expect(detail.vehiclesListQuery).toEqual({ ownerId: user.id });
        expect(detail.recentVehicles).toHaveLength(1);
    });

    it('updates owner verification_status with audit path', async () => {
        accounts.findUserById.mockResolvedValue(user);
        accounts.findRoles.mockResolvedValue(['owner']);
        accounts.lockOwnerProfile.mockResolvedValue({
            userId: user.id,
            displayName: 'Ada Fleet',
            verificationStatus: 'pending',
            verifiedAt: null,
            verifiedBy: null,
        });
        accounts.updateOwnerVerification.mockResolvedValue({
            userId: user.id,
            verificationStatus: 'verified',
            verifiedAt: new Date('2026-03-01T00:00:00.000Z'),
            verifiedBy: 'admin-1',
        });
        const result = await service.updateOwnerVerification(
            'admin-1',
            user.id,
            'verified',
            'docs ok',
        );
        expect(accounts.updateOwnerVerification).toHaveBeenCalledWith(
            'admin-1',
            user.id,
            'verified',
            'docs ok',
            {},
        );
        expect(result.verificationStatus).toBe('verified');
    });

    it('is idempotent when verification_status already matches', async () => {
        accounts.findUserById.mockResolvedValue(user);
        accounts.findRoles.mockResolvedValue(['owner']);
        accounts.lockOwnerProfile.mockResolvedValue({
            userId: user.id,
            displayName: 'Ada Fleet',
            verificationStatus: 'verified',
            verifiedAt: new Date('2026-02-01T00:00:00.000Z'),
            verifiedBy: 'admin-0',
        });
        const result = await service.updateOwnerVerification(
            'admin-1',
            user.id,
            'verified',
        );
        expect(accounts.updateOwnerVerification).not.toHaveBeenCalled();
        expect(result.verifiedBy).toBe('admin-0');
    });
});
