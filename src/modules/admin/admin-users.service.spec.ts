import {
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { AdminUsersService } from './admin-users.service';

const user = {
    id: 'user-1',
    status: 'active' as const,
    suspendedReason: null,
    suspendedAt: null,
    firstName: 'A',
    lastName: 'B',
    phoneE164: '+919999999999',
    createdAt: new Date(),
};

describe('AdminUsersService', () => {
    const users = {
        listStaff: jest.fn(),
        lockUser: jest.fn(),
        suspend: jest.fn(),
        unsuspend: jest.fn(),
        grantStaffRole: jest.fn(),
        revokeStaffRole: jest.fn(),
        findActiveRoles: jest.fn(),
        countActivePlatformAdmins: jest.fn(),
    };
    const database = {
        transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
            fn({}),
        ),
    };
    const logger = { info: jest.fn() };
    let service: AdminUsersService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (tx: unknown) => Promise<unknown>) => fn({}),
        );
        service = new AdminUsersService(
            users as never,
            database as never,
            logger as never,
        );
    });

    it('refuses self-suspend', async () => {
        await expect(
            service.suspend('user-1', 'user-1', 'nope'),
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('suspends and returns roles after session revoke path', async () => {
        users.lockUser.mockResolvedValue(user);
        users.suspend.mockResolvedValue({
            ...user,
            status: 'suspended',
            suspendedReason: 'abuse',
            suspendedAt: new Date('2026-03-01T00:00:00.000Z'),
        });
        users.findActiveRoles.mockResolvedValue(['customer']);
        const result = await service.suspend('admin-1', 'user-1', 'abuse');
        expect(users.suspend).toHaveBeenCalledWith(
            'admin-1',
            'user-1',
            'abuse',
            {},
        );
        expect(result.status).toBe('suspended');
    });

    it('is idempotent when already suspended', async () => {
        users.lockUser.mockResolvedValue({
            ...user,
            status: 'suspended',
            suspendedReason: 'prior',
            suspendedAt: new Date(),
        });
        users.findActiveRoles.mockResolvedValue(['customer']);
        const result = await service.suspend('admin-1', 'user-1');
        expect(users.suspend).not.toHaveBeenCalled();
        expect(result.status).toBe('suspended');
    });

    it('blocks revoking the last platform_admin', async () => {
        users.lockUser.mockResolvedValue(user);
        users.findActiveRoles.mockResolvedValue(['platform_admin']);
        users.countActivePlatformAdmins.mockResolvedValue(1);
        await expect(
            service.revokeRole('admin-2', 'user-1', 'platform_admin'),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('blocks self platform_admin revoke', async () => {
        await expect(
            service.revokeRole('user-1', 'user-1', 'platform_admin'),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('throws when grant target is missing', async () => {
        users.lockUser.mockResolvedValue(undefined);
        await expect(
            service.grantRole('admin-1', 'missing', 'sub_admin'),
        ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('unsuspends a suspended user', async () => {
        users.lockUser.mockResolvedValue({
            ...user,
            status: 'suspended',
            suspendedReason: 'abuse',
            suspendedAt: new Date('2026-03-01T00:00:00.000Z'),
        });
        users.unsuspend.mockResolvedValue({
            ...user,
            status: 'active',
            suspendedReason: null,
            suspendedAt: null,
        });
        users.findActiveRoles.mockResolvedValue(['customer']);
        const result = await service.unsuspend('admin-1', 'user-1');
        expect(users.unsuspend).toHaveBeenCalledWith('admin-1', 'user-1', {});
        expect(result.status).toBe('active');
    });

    it('grants sub_admin on an active user and refuses suspended targets', async () => {
        users.lockUser.mockResolvedValue(user);
        users.grantStaffRole.mockResolvedValue(undefined);
        users.findActiveRoles.mockResolvedValue(['customer', 'sub_admin']);
        const granted = await service.grantRole(
            'admin-1',
            'user-1',
            'sub_admin',
        );
        expect(users.grantStaffRole).toHaveBeenCalledWith(
            'admin-1',
            'user-1',
            'sub_admin',
            {},
        );
        expect(granted.roles).toContain('sub_admin');

        users.lockUser.mockResolvedValue({
            ...user,
            status: 'suspended',
        });
        await expect(
            service.grantRole('admin-1', 'user-1', 'sub_admin'),
        ).rejects.toBeInstanceOf(ConflictError);
    });
});
