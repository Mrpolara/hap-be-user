import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    ilike,
    isNull,
    or,
    sql,
    type SQL,
} from 'drizzle-orm';

import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';
import type { AdminSortOrder } from '@/common/http/admin-list-query.dto';
import { escapeIlike, isUuid } from '@/common/http/admin-list-search';
import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import {
    auditLogs,
    bookings,
    ownerProfiles,
    userDocuments,
    userRoles,
    users,
    vehicles,
} from '@/database/schema';
import type {
    DocumentStatus,
    DocumentType,
    User,
    UserRole,
    UserStatus,
    VerificationStatus,
} from '@/database/types';

import type { AdminOwnerVerificationTarget } from './dto/patch-owner-verification.request.dto';

import type { AdminCustomerSortBy } from './dto/list-admin-customers.query.dto';
import type { AdminOwnerSortBy } from './dto/list-admin-owners.query.dto';

export type AdminCustomerListFilter = {
    status?: UserStatus;
    q?: string;
    sortBy: AdminCustomerSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

export type AdminOwnerListFilter = {
    status?: UserStatus;
    verificationStatus?: VerificationStatus;
    q?: string;
    sortBy: AdminOwnerSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

export type AdminKycDocSummary = {
    documentType: DocumentType;
    status: DocumentStatus;
    reviewedAt: Date | null;
    verifiedAt: Date | null;
};

export type AdminBookingSummary = {
    id: string;
    status: string;
    startTime: Date;
    endTime: Date;
    totalAmount: string;
    createdAt: Date;
};

export type AdminVehicleSummary = {
    id: string;
    brand: string;
    model: string;
    status: string;
    vehicleType: string;
    createdAt: Date;
};

export type AdminCustomerListRow = {
    user: User;
    roles: UserRole[];
};

export type AdminOwnerListRow = {
    user: User;
    roles: UserRole[];
    displayName: string;
    verificationStatus: VerificationStatus;
    payoutAccountPresent: boolean;
};

/*
 * Persistence for admin customer and owner reads.
 * KYC numbers and payout_account_ref values never leave this layer as secrets.
 */
@Injectable()
export class AdminAccountsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Users with an unrevoked customer role. Soft-deleted rows stay hidden.
     */
    async listCustomers(
        filter: AdminCustomerListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: AdminCustomerListRow[]; total: number }> {
        const where = this.customerWhere(filter);
        const order = this.customerOrder(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count(sql`DISTINCT ${users.id}`) })
            .from(users)
            .innerJoin(
                userRoles,
                and(
                    eq(userRoles.userId, users.id),
                    eq(userRoles.role, 'customer'),
                    isNull(userRoles.revokedAt),
                ),
            )
            .where(where);
        const rows = await db
            .select({
                user: users,
                roles: sql<UserRole[]>`coalesce(
                    (
                        SELECT json_agg(r.role ORDER BY r.role)
                        FROM user_roles r
                        WHERE r.user_id = ${users.id} AND r.revoked_at IS NULL
                    ),
                    '[]'::json
                )`,
            })
            .from(users)
            .innerJoin(
                userRoles,
                and(
                    eq(userRoles.userId, users.id),
                    eq(userRoles.role, 'customer'),
                    isNull(userRoles.revokedAt),
                ),
            )
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows: rows.map((row) => ({
                user: row.user,
                roles: row.roles,
            })),
            total: Number(totalRow?.total ?? 0),
        };
    }

    /*
     * Owners with profile + unrevoked owner role. Soft-deleted users stay hidden.
     * payoutAccountPresent is a boolean; the raw ref is never selected.
     */
    async listOwners(
        filter: AdminOwnerListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: AdminOwnerListRow[]; total: number }> {
        const where = this.ownerWhere(filter);
        const order = this.ownerOrder(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count() })
            .from(users)
            .innerJoin(
                userRoles,
                and(
                    eq(userRoles.userId, users.id),
                    eq(userRoles.role, 'owner'),
                    isNull(userRoles.revokedAt),
                ),
            )
            .innerJoin(ownerProfiles, eq(ownerProfiles.userId, users.id))
            .where(where);
        const rows = await db
            .select({
                user: users,
                displayName: ownerProfiles.displayName,
                verificationStatus: ownerProfiles.verificationStatus,
                payoutAccountPresent: sql<boolean>`${ownerProfiles.payoutAccountRef} IS NOT NULL AND length(trim(${ownerProfiles.payoutAccountRef})) > 0`,
                roles: sql<UserRole[]>`coalesce(
                    (
                        SELECT json_agg(r.role ORDER BY r.role)
                        FROM user_roles r
                        WHERE r.user_id = ${users.id} AND r.revoked_at IS NULL
                    ),
                    '[]'::json
                )`,
            })
            .from(users)
            .innerJoin(
                userRoles,
                and(
                    eq(userRoles.userId, users.id),
                    eq(userRoles.role, 'owner'),
                    isNull(userRoles.revokedAt),
                ),
            )
            .innerJoin(ownerProfiles, eq(ownerProfiles.userId, users.id))
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows: rows.map((row) => ({
                user: row.user,
                roles: row.roles,
                displayName: row.displayName,
                verificationStatus: row.verificationStatus,
                payoutAccountPresent: Boolean(row.payoutAccountPresent),
            })),
            total: Number(totalRow?.total ?? 0),
        };
    }

    async findUserById(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        const [row] = await db
            .select()
            .from(users)
            .where(and(eq(users.id, userId), isNull(users.deletedAt)))
            .limit(1);
        return row;
    }

    async findRoles(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserRole[]> {
        const rows = await db
            .select({ role: userRoles.role })
            .from(userRoles)
            .where(
                and(eq(userRoles.userId, userId), isNull(userRoles.revokedAt)),
            );
        return rows.map((row) => row.role);
    }

    async findOwnerProfile(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<
        | {
              displayName: string;
              verificationStatus: VerificationStatus;
              payoutAccountPresent: boolean;
              verifiedAt: Date | null;
          }
        | undefined
    > {
        const [row] = await db
            .select({
                displayName: ownerProfiles.displayName,
                verificationStatus: ownerProfiles.verificationStatus,
                payoutAccountPresent: sql<boolean>`${ownerProfiles.payoutAccountRef} IS NOT NULL AND length(trim(${ownerProfiles.payoutAccountRef})) > 0`,
                verifiedAt: ownerProfiles.verifiedAt,
            })
            .from(ownerProfiles)
            .where(eq(ownerProfiles.userId, userId))
            .limit(1);
        if (!row) return undefined;
        return {
            displayName: row.displayName,
            verificationStatus: row.verificationStatus,
            payoutAccountPresent: Boolean(row.payoutAccountPresent),
            verifiedAt: row.verifiedAt,
        };
    }

    /*
     * Locks the owner_profiles row for a verification_status mutation.
     */
    async lockOwnerProfile(
        userId: string,
        tx: DrizzleDbOrTx,
    ): Promise<
        | {
              userId: string;
              displayName: string;
              verificationStatus: VerificationStatus;
              verifiedAt: Date | null;
              verifiedBy: string | null;
          }
        | undefined
    > {
        const [row] = await tx
            .select({
                userId: ownerProfiles.userId,
                displayName: ownerProfiles.displayName,
                verificationStatus: ownerProfiles.verificationStatus,
                verifiedAt: ownerProfiles.verifiedAt,
                verifiedBy: ownerProfiles.verifiedBy,
            })
            .from(ownerProfiles)
            .where(eq(ownerProfiles.userId, userId))
            .for('update');
        return row;
    }

    /*
     * Sets owner verification_status and writes one audit row in the same tx.
     * verified → stamps verified_by / verified_at; other targets clear them.
     */
    async updateOwnerVerification(
        actorId: string,
        userId: string,
        status: AdminOwnerVerificationTarget,
        reason: string | null,
        tx: DrizzleDbOrTx,
    ): Promise<{
        userId: string;
        verificationStatus: VerificationStatus;
        verifiedAt: Date | null;
        verifiedBy: string | null;
    }> {
        const now = new Date();
        const verified = status === 'verified';
        const [row] = await tx
            .update(ownerProfiles)
            .set({
                verificationStatus: status,
                verifiedBy: verified ? actorId : null,
                verifiedAt: verified ? now : null,
                updatedAt: now,
            })
            .where(eq(ownerProfiles.userId, userId))
            .returning({
                userId: ownerProfiles.userId,
                verificationStatus: ownerProfiles.verificationStatus,
                verifiedAt: ownerProfiles.verifiedAt,
                verifiedBy: ownerProfiles.verifiedBy,
            });
        if (!row) throw new PersistenceInvariantException();
        await tx.insert(auditLogs).values({
            actorId,
            action: `owner_profile.verification_${status}`,
            entityType: 'owner_profile',
            entityId: userId,
            metadata: reason ? { reason, status } : { status },
        });
        return row;
    }

    /*
     * Live KYC rows only (not superseded). Numbers are never selected.
     */
    async kycSummary(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<AdminKycDocSummary[]> {
        return db
            .select({
                documentType: userDocuments.documentType,
                status: userDocuments.status,
                reviewedAt: userDocuments.reviewedAt,
                verifiedAt: userDocuments.verifiedAt,
            })
            .from(userDocuments)
            .where(
                and(
                    eq(userDocuments.userId, userId),
                    sql`${userDocuments.status} <> 'superseded'`,
                ),
            )
            .orderBy(asc(userDocuments.documentType));
    }

    async recentBookingsForCustomer(
        customerId: string,
        limit: number,
        db: DrizzleDbOrTx = this.db,
    ): Promise<AdminBookingSummary[]> {
        return db
            .select({
                id: bookings.id,
                status: bookings.status,
                startTime: bookings.startTime,
                endTime: bookings.endTime,
                totalAmount: bookings.totalAmount,
                createdAt: bookings.createdAt,
            })
            .from(bookings)
            .where(eq(bookings.customerId, customerId))
            .orderBy(desc(bookings.createdAt))
            .limit(limit);
    }

    async bookingCountForCustomer(
        customerId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<number> {
        const [row] = await db
            .select({ total: count() })
            .from(bookings)
            .where(eq(bookings.customerId, customerId));
        return Number(row?.total ?? 0);
    }

    async vehiclesForOwner(
        ownerId: string,
        limit: number,
        db: DrizzleDbOrTx = this.db,
    ): Promise<AdminVehicleSummary[]> {
        return db
            .select({
                id: vehicles.id,
                brand: vehicles.brand,
                model: vehicles.model,
                status: vehicles.status,
                vehicleType: vehicles.vehicleType,
                createdAt: vehicles.createdAt,
            })
            .from(vehicles)
            .where(eq(vehicles.ownerId, ownerId))
            .orderBy(desc(vehicles.createdAt))
            .limit(limit);
    }

    async vehicleCountForOwner(
        ownerId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<number> {
        const [row] = await db
            .select({ total: count() })
            .from(vehicles)
            .where(eq(vehicles.ownerId, ownerId));
        return Number(row?.total ?? 0);
    }

    private customerWhere(filter: AdminCustomerListFilter): SQL | undefined {
        const parts: SQL[] = [isNull(users.deletedAt)];
        if (filter.status) {
            parts.push(eq(users.status, filter.status));
        }
        if (filter.q) {
            parts.push(this.userSearch(filter.q));
        }
        return and(...parts);
    }

    private ownerWhere(filter: AdminOwnerListFilter): SQL | undefined {
        const parts: SQL[] = [isNull(users.deletedAt)];
        if (filter.status) {
            parts.push(eq(users.status, filter.status));
        }
        if (filter.verificationStatus) {
            parts.push(
                eq(ownerProfiles.verificationStatus, filter.verificationStatus),
            );
        }
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [
                ilike(users.phoneE164, pattern),
                ilike(users.firstName, pattern),
                ilike(users.lastName, pattern),
                ilike(ownerProfiles.displayName, pattern),
            ];
            if (isUuid(filter.q)) {
                searchParts.unshift(eq(users.id, filter.q));
            }
            parts.push(or(...searchParts)!);
        }
        return and(...parts);
    }

    private userSearch(q: string): SQL {
        const pattern = `%${escapeIlike(q)}%`;
        const searchParts: SQL[] = [
            ilike(users.phoneE164, pattern),
            ilike(users.firstName, pattern),
            ilike(users.lastName, pattern),
        ];
        if (isUuid(q)) {
            searchParts.unshift(eq(users.id, q));
        }
        return or(...searchParts)!;
    }

    private customerOrder(
        sortBy: AdminCustomerSortBy,
        sortOrder: AdminSortOrder,
    ) {
        const column = {
            createdAt: users.createdAt,
            updatedAt: users.updatedAt,
            status: users.status,
            phoneE164: users.phoneE164,
            firstName: users.firstName,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(users.id)] as const;
    }

    private ownerOrder(sortBy: AdminOwnerSortBy, sortOrder: AdminSortOrder) {
        const column = {
            createdAt: users.createdAt,
            updatedAt: users.updatedAt,
            status: users.status,
            verificationStatus: ownerProfiles.verificationStatus,
            displayName: ownerProfiles.displayName,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(users.id)] as const;
    }
}
