import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    ilike,
    inArray,
    isNull,
    or,
    sql,
    type SQL,
} from 'drizzle-orm';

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
    disputes,
    payments,
    payouts,
    platformSettings,
    refunds,
    taxRules,
    userDocuments,
    users,
    vehicles,
} from '@/database/schema';
import type {
    Booking,
    BookingStatus,
    Payment,
    PaymentStatus,
    PayoutStatus,
} from '@/database/types';

import type { AdminBookingSortBy } from './dto/list-admin-bookings.query.dto';
import type { AdminPaymentSortBy } from './dto/list-admin-payments.query.dto';
import type { AdminPayoutSortBy } from './dto/list-admin-payouts.query.dto';

export type AdminBookingListFilter = {
    status?: BookingStatus;
    customerId?: string;
    vehicleId?: string;
    ownerId?: string;
    q?: string;
    sortBy: AdminBookingSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

export type AdminPaymentListFilter = {
    status?: PaymentStatus;
    bookingId?: string;
    customerId?: string;
    q?: string;
    sortBy: AdminPaymentSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

export type AdminPayoutListFilter = {
    status?: PayoutStatus;
    ownerId?: string;
    q?: string;
    sortBy: AdminPayoutSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

export type AdminBookingListRow = {
    booking: Booking;
    vehicleBrand: string;
    vehicleModel: string;
    vehicleType: string;
    ownerId: string;
    customerPhone: string | null;
    amountCharged: string | null;
};

export type AdminPaymentListRow = {
    payment: Payment;
    customerId: string;
    bookingStatus: BookingStatus;
};

export type AdminRefundRow = {
    id: string;
    bookingId: string;
    paymentId: string;
    kind: string;
    amount: string;
    currency: string;
    status: string;
    failureCode: string | null;
    createdAt: Date;
};

export type AdminDashboardCounters = {
    pendingDocuments: number;
    pendingVehicles: number;
    openDisputes: number;
    activeBookings: number;
    confirmedBookings: number;
    failedPayments: number;
    pendingPayouts: number;
    suspendedUsers: number;
};

/*
 * Persistence for admin bookings, payments, payouts, settings, tax, dashboard.
 */
@Injectable()
export class AdminOpsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async listBookings(
        filter: AdminBookingListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: AdminBookingListRow[]; total: number }> {
        const where = this.bookingWhere(filter);
        const order = this.bookingOrder(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count() })
            .from(bookings)
            .innerJoin(vehicles, eq(vehicles.id, bookings.vehicleId))
            .innerJoin(users, eq(users.id, bookings.customerId))
            .where(where);
        const rows = await db
            .select({
                booking: bookings,
                vehicleBrand: vehicles.brand,
                vehicleModel: vehicles.model,
                vehicleType: vehicles.vehicleType,
                ownerId: vehicles.ownerId,
                customerPhone: users.phoneE164,
                amountCharged: sql<
                    string | null
                >`(SELECT p.amount FROM payments p WHERE p.booking_id = ${bookings.id} AND p.status IN ('succeeded', 'refunded') ORDER BY p.paid_at DESC NULLS LAST LIMIT 1)`,
            })
            .from(bookings)
            .innerJoin(vehicles, eq(vehicles.id, bookings.vehicleId))
            .innerJoin(users, eq(users.id, bookings.customerId))
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return { rows, total: Number(totalRow?.total ?? 0) };
    }

    async findBookingDetail(
        bookingId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<
        | {
              booking: Booking;
              vehicleBrand: string;
              vehicleModel: string;
              vehicleType: string;
              vehicleColor: string;
              ownerId: string;
              customerPhone: string | null;
              payments: Payment[];
              refunds: AdminRefundRow[];
          }
        | undefined
    > {
        const [row] = await db
            .select({
                booking: bookings,
                vehicleBrand: vehicles.brand,
                vehicleModel: vehicles.model,
                vehicleType: vehicles.vehicleType,
                vehicleColor: vehicles.color,
                ownerId: vehicles.ownerId,
                customerPhone: users.phoneE164,
            })
            .from(bookings)
            .innerJoin(vehicles, eq(vehicles.id, bookings.vehicleId))
            .innerJoin(users, eq(users.id, bookings.customerId))
            .where(eq(bookings.id, bookingId))
            .limit(1);
        if (!row) return undefined;
        const paymentRows = await db
            .select()
            .from(payments)
            .where(eq(payments.bookingId, bookingId))
            .orderBy(desc(payments.createdAt));
        const refundRows = await db
            .select({
                id: refunds.id,
                bookingId: refunds.bookingId,
                paymentId: refunds.paymentId,
                kind: refunds.kind,
                amount: refunds.amount,
                currency: refunds.currency,
                status: refunds.status,
                failureCode: refunds.failureCode,
                createdAt: refunds.createdAt,
            })
            .from(refunds)
            .where(eq(refunds.bookingId, bookingId))
            .orderBy(desc(refunds.createdAt));
        return {
            ...row,
            payments: paymentRows,
            refunds: refundRows,
        };
    }

    async lockBooking(
        bookingId: string,
        tx: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await tx
            .select()
            .from(bookings)
            .where(eq(bookings.id, bookingId))
            .for('update');
        return row;
    }

    async replaceBookingStatus(
        bookingId: string,
        fromStatuses: BookingStatus[],
        patch: {
            status: BookingStatus;
            cancelledAt: Date;
            cancelledBy: string;
            cancellationReason: string | null;
        },
        tx: DrizzleDbOrTx,
    ): Promise<Booking | undefined> {
        const [row] = await tx
            .update(bookings)
            .set({ ...patch, updatedAt: new Date() })
            .where(
                and(
                    eq(bookings.id, bookingId),
                    inArray(bookings.status, fromStatuses),
                ),
            )
            .returning();
        return row;
    }

    async insertAudit(
        actorId: string,
        action: string,
        entityType: string,
        entityId: string,
        metadata: Record<string, unknown> | null,
        tx: DrizzleDbOrTx,
    ): Promise<void> {
        await tx.insert(auditLogs).values({
            actorId,
            action,
            entityType,
            entityId,
            metadata,
        });
    }

    async listPayments(
        filter: AdminPaymentListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: AdminPaymentListRow[]; total: number }> {
        const where = this.paymentWhere(filter);
        const order = this.paymentOrder(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count() })
            .from(payments)
            .innerJoin(bookings, eq(bookings.id, payments.bookingId))
            .where(where);
        const rows = await db
            .select({
                payment: payments,
                customerId: bookings.customerId,
                bookingStatus: bookings.status,
            })
            .from(payments)
            .innerJoin(bookings, eq(bookings.id, payments.bookingId))
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return { rows, total: Number(totalRow?.total ?? 0) };
    }

    async findPaymentDetail(
        paymentId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<
        | {
              payment: Payment;
              customerId: string;
              bookingStatus: BookingStatus;
              refunds: AdminRefundRow[];
          }
        | undefined
    > {
        const [row] = await db
            .select({
                payment: payments,
                customerId: bookings.customerId,
                bookingStatus: bookings.status,
            })
            .from(payments)
            .innerJoin(bookings, eq(bookings.id, payments.bookingId))
            .where(eq(payments.id, paymentId))
            .limit(1);
        if (!row) return undefined;
        const refundRows = await db
            .select({
                id: refunds.id,
                bookingId: refunds.bookingId,
                paymentId: refunds.paymentId,
                kind: refunds.kind,
                amount: refunds.amount,
                currency: refunds.currency,
                status: refunds.status,
                failureCode: refunds.failureCode,
                createdAt: refunds.createdAt,
            })
            .from(refunds)
            .where(eq(refunds.paymentId, paymentId))
            .orderBy(desc(refunds.createdAt));
        return { ...row, refunds: refundRows };
    }

    async listPayouts(
        filter: AdminPayoutListFilter,
        db: DrizzleDbOrTx = this.db,
    ) {
        const where = this.payoutWhere(filter);
        const order = this.payoutOrder(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count() })
            .from(payouts)
            .where(where);
        const rows = await db
            .select()
            .from(payouts)
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return { rows, total: Number(totalRow?.total ?? 0) };
    }

    async getPlatformSettings(db: DrizzleDbOrTx = this.db) {
        const [row] = await db.select().from(platformSettings).limit(1);
        return row;
    }

    async patchPlatformSettings(
        patch: Partial<{
            cancellationFeeBps: number;
            commissionBps: number | null;
            paymentDeadlineMinutes: number;
            ownerApprovalDeadlineMinutes: number;
            disputeWindowDays: number;
            kycRetentionYears: number;
            accountErasurePolicyConfirmed: boolean;
        }>,
        actorId: string,
        tx: DrizzleDbOrTx,
    ) {
        const [row] = await tx
            .update(platformSettings)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(platformSettings.id, 1))
            .returning();
        await tx.insert(auditLogs).values({
            actorId,
            action: 'platform_settings.updated',
            entityType: 'platform_settings',
            entityId: '00000000-0000-4000-8000-000000000001',
            metadata: { keys: Object.keys(patch) },
        });
        return row;
    }

    async listTaxRules(db: DrizzleDbOrTx = this.db) {
        return db
            .select()
            .from(taxRules)
            .orderBy(desc(taxRules.effectiveFrom), desc(taxRules.createdAt));
    }

    async dashboardCounters(
        db: DrizzleDbOrTx = this.db,
    ): Promise<AdminDashboardCounters> {
        const one = async (query: Promise<{ total: number }[]>) =>
            Number((await query)[0]?.total ?? 0);
        const [
            pendingDocuments,
            pendingVehicles,
            openDisputes,
            activeBookings,
            confirmedBookings,
            failedPayments,
            pendingPayouts,
            suspendedUsers,
        ] = await Promise.all([
            one(
                db
                    .select({ total: count() })
                    .from(userDocuments)
                    .where(
                        inArray(userDocuments.status, [
                            'pending',
                            'under_review',
                        ]),
                    ),
            ),
            one(
                db
                    .select({ total: count() })
                    .from(vehicles)
                    .where(eq(vehicles.status, 'pending_verification')),
            ),
            one(
                db
                    .select({ total: count() })
                    .from(disputes)
                    .where(eq(disputes.status, 'open')),
            ),
            one(
                db
                    .select({ total: count() })
                    .from(bookings)
                    .where(eq(bookings.status, 'active')),
            ),
            one(
                db
                    .select({ total: count() })
                    .from(bookings)
                    .where(eq(bookings.status, 'confirmed')),
            ),
            one(
                db
                    .select({ total: count() })
                    .from(payments)
                    .where(eq(payments.status, 'failed')),
            ),
            one(
                db
                    .select({ total: count() })
                    .from(payouts)
                    .where(eq(payouts.status, 'pending')),
            ),
            one(
                db
                    .select({ total: count() })
                    .from(users)
                    .where(
                        and(
                            eq(users.status, 'suspended'),
                            isNull(users.deletedAt),
                        ),
                    ),
            ),
        ]);
        return {
            pendingDocuments,
            pendingVehicles,
            openDisputes,
            activeBookings,
            confirmedBookings,
            failedPayments,
            pendingPayouts,
            suspendedUsers,
        };
    }

    private bookingWhere(filter: AdminBookingListFilter): SQL | undefined {
        const parts: SQL[] = [];
        if (filter.status) parts.push(eq(bookings.status, filter.status));
        if (filter.customerId)
            parts.push(eq(bookings.customerId, filter.customerId));
        if (filter.vehicleId)
            parts.push(eq(bookings.vehicleId, filter.vehicleId));
        if (filter.ownerId) parts.push(eq(vehicles.ownerId, filter.ownerId));
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [ilike(users.phoneE164, pattern)];
            if (isUuid(filter.q)) {
                searchParts.unshift(
                    eq(bookings.id, filter.q),
                    eq(bookings.customerId, filter.q),
                    eq(bookings.vehicleId, filter.q),
                );
            }
            parts.push(or(...searchParts)!);
        }
        return parts.length ? and(...parts) : undefined;
    }

    private bookingOrder(
        sortBy: AdminBookingSortBy,
        sortOrder: AdminSortOrder,
    ) {
        const column = {
            createdAt: bookings.createdAt,
            startTime: bookings.startTime,
            endTime: bookings.endTime,
            status: bookings.status,
            totalAmount: bookings.totalAmount,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(bookings.id)] as const;
    }

    private paymentWhere(filter: AdminPaymentListFilter): SQL | undefined {
        const parts: SQL[] = [];
        if (filter.status) parts.push(eq(payments.status, filter.status));
        if (filter.bookingId)
            parts.push(eq(payments.bookingId, filter.bookingId));
        if (filter.customerId)
            parts.push(eq(bookings.customerId, filter.customerId));
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [
                ilike(payments.providerOrderId, pattern),
                ilike(payments.providerPaymentId, pattern),
                ilike(payments.failureCode, pattern),
            ];
            if (isUuid(filter.q)) {
                searchParts.unshift(
                    eq(payments.id, filter.q),
                    eq(payments.bookingId, filter.q),
                );
            }
            parts.push(or(...searchParts)!);
        }
        return parts.length ? and(...parts) : undefined;
    }

    private paymentOrder(
        sortBy: AdminPaymentSortBy,
        sortOrder: AdminSortOrder,
    ) {
        const column = {
            createdAt: payments.createdAt,
            paidAt: payments.paidAt,
            status: payments.status,
            amount: payments.amount,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(payments.id)] as const;
    }

    private payoutWhere(filter: AdminPayoutListFilter): SQL | undefined {
        const parts: SQL[] = [];
        if (filter.status) parts.push(eq(payouts.status, filter.status));
        if (filter.ownerId) parts.push(eq(payouts.ownerId, filter.ownerId));
        if (filter.q && isUuid(filter.q)) {
            parts.push(
                or(eq(payouts.id, filter.q), eq(payouts.ownerId, filter.q))!,
            );
        }
        return parts.length ? and(...parts) : undefined;
    }

    private payoutOrder(sortBy: AdminPayoutSortBy, sortOrder: AdminSortOrder) {
        const column = {
            createdAt: payouts.createdAt,
            eligibleAt: payouts.eligibleAt,
            status: payouts.status,
            amount: payouts.amount,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(payouts.id)] as const;
    }
}
