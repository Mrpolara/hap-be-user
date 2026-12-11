import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import { NotFoundError } from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { User, UserRole, UserStatus, VerificationStatus } from '@/database/types';

import {
    AdminAccountsRepository,
    type AdminBookingSummary,
    type AdminKycDocSummary,
    type AdminVehicleSummary,
} from './accounts.repository';
import {
    ADMIN_CUSTOMER_SORT_FIELDS,
    type ListAdminCustomersQueryDto,
} from './dto/list-admin-customers.query.dto';
import {
    ADMIN_OWNER_SORT_FIELDS,
    type ListAdminOwnersQueryDto,
} from './dto/list-admin-owners.query.dto';
import type { AdminOwnerVerificationTarget } from './dto/patch-owner-verification.request.dto';

export type AdminUserProfileView = {
    id: string;
    firstName: string | null;
    lastName: string | null;
    phoneE164: string | null;
    email: string | null;
    status: UserStatus;
    suspendedReason: string | null;
    suspendedAt: Date | null;
    roles: UserRole[];
    createdAt: Date;
    updatedAt: Date;
};

export type AdminCustomerListItem = AdminUserProfileView & {
    kycSummary: AdminKycDocSummary[];
    bookingCount: number;
};

export type AdminCustomerDetail = AdminUserProfileView & {
    kycSummary: AdminKycDocSummary[];
    bookingCount: number;
    recentBookings: AdminBookingSummary[];
    bookingsListQuery: { customerId: string };
};

export type AdminOwnerListItem = AdminUserProfileView & {
    displayName: string;
    verificationStatus: VerificationStatus;
    payoutAccountPresent: boolean;
    kycSummary: AdminKycDocSummary[];
    vehicleCount: number;
};

export type AdminOwnerDetail = AdminOwnerListItem & {
    verifiedAt: Date | null;
    recentVehicles: AdminVehicleSummary[];
    vehiclesListQuery: { ownerId: string };
};

/*
 * Admin customer and owner directory. Reads aggregate KYC and history summaries
 * without exposing ciphertext, document numbers, or payout account refs.
 */
@Injectable()
export class AdminAccountsService {
    constructor(
        private readonly accounts: AdminAccountsRepository,
        private readonly database: DatabaseTransaction,
        @InjectPinoLogger(AdminAccountsService.name)
        private readonly logger: PinoLogger,
    ) {}

    /*
     * Customer table with search, whitelist sort, status filter, and page totals.
     * KYC summary is per-row for the list so the UI can show verification chips.
     */
    async listCustomers(
        query: ListAdminCustomersQueryDto,
    ): Promise<AdminListPage<AdminCustomerListItem>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_CUSTOMER_SORT_FIELDS,
            'createdAt',
        );
        const { rows, total } = await this.accounts.listCustomers({
            status: query.status,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        const items = await Promise.all(
            rows.map(async (row) => {
                const [kycSummary, bookingCount] = await Promise.all([
                    this.accounts.kycSummary(row.user.id),
                    this.accounts.bookingCountForCustomer(row.user.id),
                ]);
                return {
                    ...this.toProfile(row.user, row.roles),
                    kycSummary,
                    bookingCount,
                };
            }),
        );
        return adminListPage(items, total, list.page, list.limit);
    }

    /*
     * One customer snapshot: profile, roles, KYC, and recent bookings.
     * bookingsListQuery tells the UI how to open the full admin bookings list.
     */
    async getCustomer(userId: string): Promise<AdminCustomerDetail> {
        return this.database.transaction(async (tx) => {
            const user = await this.accounts.findUserById(userId, tx);
            if (!user) throw new NotFoundError('Customer not found');
            const roles = await this.accounts.findRoles(userId, tx);
            if (!roles.includes('customer')) {
                throw new NotFoundError('Customer not found');
            }
            const [kycSummary, bookingCount, recentBookings] =
                await Promise.all([
                    this.accounts.kycSummary(userId, tx),
                    this.accounts.bookingCountForCustomer(userId, tx),
                    this.accounts.recentBookingsForCustomer(userId, 10, tx),
                ]);
            this.logger.info(
                { userId, bookingCount },
                'Admin customer detail loaded',
            );
            return {
                ...this.toProfile(user, roles),
                kycSummary,
                bookingCount,
                recentBookings,
                bookingsListQuery: { customerId: userId },
            };
        });
    }

    /*
     * Owner table with search, whitelist sort, status/verification filters.
     * payoutAccountPresent is boolean only — the tokenized ref never leaves SQL.
     */
    async listOwners(
        query: ListAdminOwnersQueryDto,
    ): Promise<AdminListPage<AdminOwnerListItem>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_OWNER_SORT_FIELDS,
            'createdAt',
        );
        const { rows, total } = await this.accounts.listOwners({
            status: query.status,
            verificationStatus: query.verificationStatus,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        const items = await Promise.all(
            rows.map(async (row) => {
                const [kycSummary, vehicleCount] = await Promise.all([
                    this.accounts.kycSummary(row.user.id),
                    this.accounts.vehicleCountForOwner(row.user.id),
                ]);
                return {
                    ...this.toProfile(row.user, row.roles),
                    displayName: row.displayName,
                    verificationStatus: row.verificationStatus,
                    payoutAccountPresent: row.payoutAccountPresent,
                    kycSummary,
                    vehicleCount,
                };
            }),
        );
        return adminListPage(items, total, list.page, list.limit);
    }

    /*
     * One owner snapshot including verification, payout-ref presence, and fleet.
     */
    async getOwner(userId: string): Promise<AdminOwnerDetail> {
        return this.database.transaction(async (tx) => {
            const user = await this.accounts.findUserById(userId, tx);
            if (!user) throw new NotFoundError('Owner not found');
            const roles = await this.accounts.findRoles(userId, tx);
            if (!roles.includes('owner')) {
                throw new NotFoundError('Owner not found');
            }
            const profile = await this.accounts.findOwnerProfile(userId, tx);
            if (!profile) throw new NotFoundError('Owner not found');
            const [kycSummary, vehicleCount, recentVehicles] =
                await Promise.all([
                    this.accounts.kycSummary(userId, tx),
                    this.accounts.vehicleCountForOwner(userId, tx),
                    this.accounts.vehiclesForOwner(userId, 20, tx),
                ]);
            this.logger.info(
                { userId, vehicleCount },
                'Admin owner detail loaded',
            );
            return {
                ...this.toProfile(user, roles),
                displayName: profile.displayName,
                verificationStatus: profile.verificationStatus,
                payoutAccountPresent: profile.payoutAccountPresent,
                verifiedAt: profile.verifiedAt,
                kycSummary,
                vehicleCount,
                recentVehicles,
                vehiclesListQuery: { ownerId: userId },
            };
        });
    }

    /*
     * Sets owner_profiles.verification_status with audit in one transaction.
     * platform_admin only at the controller. Idempotent when status matches.
     */
    async updateOwnerVerification(
        actorId: string,
        userId: string,
        status: AdminOwnerVerificationTarget,
        reason?: string,
    ): Promise<{
        userId: string;
        verificationStatus: VerificationStatus;
        verifiedAt: Date | null;
        verifiedBy: string | null;
    }> {
        const trimmed = reason?.trim() ? reason.trim() : null;
        return this.database.transaction(async (tx) => {
            const user = await this.accounts.findUserById(userId, tx);
            if (!user) throw new NotFoundError('Owner not found');
            const roles = await this.accounts.findRoles(userId, tx);
            if (!roles.includes('owner')) {
                throw new NotFoundError('Owner not found');
            }
            const locked = await this.accounts.lockOwnerProfile(userId, tx);
            if (!locked) throw new NotFoundError('Owner not found');
            if (locked.verificationStatus === status) {
                return {
                    userId: locked.userId,
                    verificationStatus: locked.verificationStatus,
                    verifiedAt: locked.verifiedAt,
                    verifiedBy: locked.verifiedBy,
                };
            }
            const updated = await this.accounts.updateOwnerVerification(
                actorId,
                userId,
                status,
                trimmed,
                tx,
            );
            this.logger.info(
                { userId, status },
                'Owner verification_status updated by admin',
            );
            return updated;
        });
    }

    private toProfile(user: User, roles: UserRole[]): AdminUserProfileView {
        return {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            phoneE164: user.phoneE164,
            email: user.email,
            status: user.status,
            suspendedReason: user.suspendedReason,
            suspendedAt: user.suspendedAt,
            roles,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };
    }
}
