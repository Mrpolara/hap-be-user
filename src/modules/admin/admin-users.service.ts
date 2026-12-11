import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import {
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { UserRole, UserStatus } from '@/database/types';

import { AdminUsersRepository } from './admin-users.repository';
import type { AdminStaffRole } from './dto/admin-role.request.dto';
import {
    ADMIN_STAFF_SORT_FIELDS,
    type ListAdminStaffQueryDto,
} from './dto/list-admin-staff.query.dto';

export type AdminStaffListItem = {
    id: string;
    firstName: string | null;
    lastName: string | null;
    phoneE164: string | null;
    status: UserStatus;
    roles: UserRole[];
    grantedAt: Date;
    createdAt: Date;
};

export type AdminUserMutationResult = {
    id: string;
    status: UserStatus;
    roles: UserRole[];
    suspendedReason: string | null;
    suspendedAt: Date | null;
};

/*
 * Staff mutations: suspend/unsuspend and grant/revoke admin roles.
 * All multi-writes commit with their audit row in one DatabaseTransaction.
 */
@Injectable()
export class AdminUsersService {
    constructor(
        private readonly users: AdminUsersRepository,
        private readonly database: DatabaseTransaction,
        @InjectPinoLogger(AdminUsersService.name)
        private readonly logger: PinoLogger,
    ) {}

    /*
     * Staff holders list for the access-management screen.
     */
    async listStaff(
        query: ListAdminStaffQueryDto,
    ): Promise<AdminListPage<AdminStaffListItem>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_STAFF_SORT_FIELDS,
            'grantedAt',
        );
        const { rows, total } = await this.users.listStaff({
            role: query.role,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(
            rows.map((row) => ({
                id: row.user.id,
                firstName: row.user.firstName,
                lastName: row.user.lastName,
                phoneE164: row.user.phoneE164,
                status: row.user.status,
                roles: row.roles,
                grantedAt: row.grantedAt,
                createdAt: row.user.createdAt,
            })),
            total,
            list.page,
            list.limit,
        );
    }

    /*
     * Suspends an active user and revokes every open session.
     * An actor cannot suspend themselves.
     */
    async suspend(
        actorId: string,
        userId: string,
        reason?: string,
    ): Promise<AdminUserMutationResult> {
        if (actorId === userId) {
            throw new ValidationError('Cannot suspend your own account');
        }
        const trimmed = reason?.trim() ? reason.trim() : null;
        return this.database.transaction(async (tx) => {
            const locked = await this.users.lockUser(userId, tx);
            if (!locked) throw new NotFoundError('User not found');
            if (locked.status === 'suspended') {
                const roles = await this.users.findActiveRoles(userId, tx);
                return {
                    id: locked.id,
                    status: locked.status,
                    roles,
                    suspendedReason: locked.suspendedReason,
                    suspendedAt: locked.suspendedAt,
                };
            }
            const updated = await this.users.suspend(
                actorId,
                userId,
                trimmed,
                tx,
            );
            if (!updated) throw new ConflictError('User cannot be suspended');
            const roles = await this.users.findActiveRoles(userId, tx);
            this.logger.info({ userId }, 'User suspended by admin');
            return {
                id: updated.id,
                status: updated.status,
                roles,
                suspendedReason: updated.suspendedReason,
                suspendedAt: updated.suspendedAt,
            };
        });
    }

    /*
     * Clears suspension. Existing sessions stay revoked until a new login.
     */
    async unsuspend(
        actorId: string,
        userId: string,
    ): Promise<AdminUserMutationResult> {
        return this.database.transaction(async (tx) => {
            const locked = await this.users.lockUser(userId, tx);
            if (!locked) throw new NotFoundError('User not found');
            if (locked.status === 'active') {
                const roles = await this.users.findActiveRoles(userId, tx);
                return {
                    id: locked.id,
                    status: locked.status,
                    roles,
                    suspendedReason: locked.suspendedReason,
                    suspendedAt: locked.suspendedAt,
                };
            }
            const updated = await this.users.unsuspend(actorId, userId, tx);
            if (!updated) throw new ConflictError('User cannot be unsuspended');
            const roles = await this.users.findActiveRoles(userId, tx);
            this.logger.info({ userId }, 'User unsuspended by admin');
            return {
                id: updated.id,
                status: updated.status,
                roles,
                suspendedReason: updated.suspendedReason,
                suspendedAt: updated.suspendedAt,
            };
        });
    }

    /*
     * Grants platform_admin or sub_admin. platform_admin-only at the controller.
     */
    async grantRole(
        actorId: string,
        userId: string,
        role: AdminStaffRole,
    ): Promise<AdminUserMutationResult> {
        return this.database.transaction(async (tx) => {
            const locked = await this.users.lockUser(userId, tx);
            if (!locked) throw new NotFoundError('User not found');
            if (locked.status !== 'active') {
                throw new ConflictError(
                    'Cannot grant roles to a suspended user',
                );
            }
            await this.users.grantStaffRole(actorId, userId, role, tx);
            const roles = await this.users.findActiveRoles(userId, tx);
            this.logger.info({ userId, role }, 'Staff role granted');
            return {
                id: locked.id,
                status: locked.status,
                roles,
                suspendedReason: locked.suspendedReason,
                suspendedAt: locked.suspendedAt,
            };
        });
    }

    /*
     * Revokes a staff role. Refuses to remove the last active platform_admin.
     * An actor cannot revoke their own platform_admin grant.
     */
    async revokeRole(
        actorId: string,
        userId: string,
        role: AdminStaffRole,
    ): Promise<AdminUserMutationResult> {
        if (actorId === userId && role === 'platform_admin') {
            throw new ForbiddenError(
                'Cannot revoke your own platform_admin role',
            );
        }
        return this.database.transaction(async (tx) => {
            const locked = await this.users.lockUser(userId, tx);
            if (!locked) throw new NotFoundError('User not found');
            if (role === 'platform_admin') {
                const admins = await this.users.countActivePlatformAdmins(tx);
                const roles = await this.users.findActiveRoles(userId, tx);
                if (roles.includes('platform_admin') && admins <= 1) {
                    throw new ConflictError(
                        'Cannot revoke the last platform_admin',
                    );
                }
            }
            const revoked = await this.users.revokeStaffRole(
                actorId,
                userId,
                role,
                tx,
            );
            if (!revoked) throw new NotFoundError('Role grant not found');
            const roles = await this.users.findActiveRoles(userId, tx);
            this.logger.info({ userId, role }, 'Staff role revoked');
            return {
                id: locked.id,
                status: locked.status,
                roles,
                suspendedReason: locked.suspendedReason,
                suspendedAt: locked.suspendedAt,
            };
        });
    }
}
