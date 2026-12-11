import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { BookingStatus, PaymentStatus, PayoutStatus } from '@/database/types';
import { PaymentsService } from '@/modules/payments/payments.service';

import {
    AdminOpsRepository,
    type AdminDashboardCounters,
    type AdminRefundRow,
} from './admin-ops.repository';
import {
    ADMIN_BOOKING_SORT_FIELDS,
    type ListAdminBookingsQueryDto,
} from './dto/list-admin-bookings.query.dto';
import {
    ADMIN_PAYMENT_SORT_FIELDS,
    type ListAdminPaymentsQueryDto,
} from './dto/list-admin-payments.query.dto';
import {
    ADMIN_PAYOUT_SORT_FIELDS,
    type ListAdminPayoutsQueryDto,
} from './dto/list-admin-payouts.query.dto';
import type { PatchPlatformSettingsRequestDto } from './dto/patch-platform-settings.request.dto';

const UNPAID_STATUSES = [
    'pending_owner_approval',
    'pending_payment',
] as const satisfies ReadonlyArray<BookingStatus>;

export type AdminBookingListItem = {
    id: string;
    customerId: string;
    customerPhone: string | null;
    vehicleId: string;
    ownerId: string;
    vehicleBrand: string;
    vehicleModel: string;
    vehicleType: string;
    status: BookingStatus;
    startAt: Date;
    endAt: Date;
    totalAmount: string;
    depositStatus: string;
    amountCharged: string | null;
    createdAt: Date;
};

export type AdminBookingDetail = AdminBookingListItem & {
    rentalAmount: string;
    taxAmount: string;
    depositAmount: string;
    currency: string;
    cancellationFeeBps: number;
    paymentDeadlineAt: Date | null;
    cancelledAt: Date | null;
    cancelledBy: string | null;
    cancellationReason: string | null;
    pickedUpAt: Date | null;
    completedAt: Date | null;
    payments: Array<{
        id: string;
        status: PaymentStatus;
        amount: string;
        failureCode: string | null;
        providerOrderId: string | null;
        paidAt: Date | null;
        createdAt: Date;
    }>;
    refunds: AdminRefundRow[];
};

export type AdminPaymentListItem = {
    id: string;
    bookingId: string;
    customerId: string;
    bookingStatus: BookingStatus;
    status: PaymentStatus;
    amount: string;
    currency: string;
    failureCode: string | null;
    providerOrderId: string | null;
    providerPaymentId: string | null;
    paidAt: Date | null;
    createdAt: Date;
};

export type AdminPaymentDetail = AdminPaymentListItem & {
    refunds: AdminRefundRow[];
};

export type AdminPayoutListItem = {
    id: string;
    ownerId: string;
    amount: string;
    status: PayoutStatus;
    eligibleAt: Date | null;
    paidAt: Date | null;
    periodStart: Date;
    periodEnd: Date;
    providerPayoutIdPresent: boolean;
    createdAt: Date;
};

export type AdminPlatformSettingsView = {
    cancellationFeeBps: number;
    /*
     * FUTURE(HAP-commission): reserved store-only; not deducted in v1.
     */
    commissionBps: number | null;
    commissionReserved: true;
    paymentDeadlineMinutes: number;
    ownerApprovalDeadlineMinutes: number;
    disputeWindowDays: number;
    kycRetentionYears: number;
    accountErasurePolicyConfirmed: boolean;
    requiredVehicleDocumentTypes: string[];
    requiredCommercialVehicleDocumentTypes: string[];
    updatedAt: Date;
};

/*
 * Admin bookings, payments, payouts ledger, settings, tax, and dashboard.
 * Cancel-support reuses payment money rules and writes an audit row.
 */
@Injectable()
export class AdminOpsService {
    constructor(
        private readonly ops: AdminOpsRepository,
        private readonly payments: PaymentsService,
        private readonly database: DatabaseTransaction,
        @InjectPinoLogger(AdminOpsService.name)
        private readonly logger: PinoLogger,
    ) {}

    async listBookings(
        query: ListAdminBookingsQueryDto,
    ): Promise<AdminListPage<AdminBookingListItem>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_BOOKING_SORT_FIELDS,
            'createdAt',
        );
        const { rows, total } = await this.ops.listBookings({
            status: query.status,
            customerId: query.customerId,
            vehicleId: query.vehicleId,
            ownerId: query.ownerId,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(
            rows.map((row) => ({
                id: row.booking.id,
                customerId: row.booking.customerId,
                customerPhone: row.customerPhone,
                vehicleId: row.booking.vehicleId,
                ownerId: row.ownerId,
                vehicleBrand: row.vehicleBrand,
                vehicleModel: row.vehicleModel,
                vehicleType: row.vehicleType,
                status: row.booking.status,
                startAt: row.booking.startTime,
                endAt: row.booking.endTime,
                totalAmount: row.booking.totalAmount,
                depositStatus: row.booking.depositStatus,
                amountCharged: row.amountCharged,
                createdAt: row.booking.createdAt,
            })),
            total,
            list.page,
            list.limit,
        );
    }

    async getBooking(bookingId: string): Promise<AdminBookingDetail> {
        const detail = await this.ops.findBookingDetail(bookingId);
        if (!detail) throw new NotFoundError('Booking not found');
        return {
            id: detail.booking.id,
            customerId: detail.booking.customerId,
            customerPhone: detail.customerPhone,
            vehicleId: detail.booking.vehicleId,
            ownerId: detail.ownerId,
            vehicleBrand: detail.vehicleBrand,
            vehicleModel: detail.vehicleModel,
            vehicleType: detail.vehicleType,
            status: detail.booking.status,
            startAt: detail.booking.startTime,
            endAt: detail.booking.endTime,
            totalAmount: detail.booking.totalAmount,
            depositStatus: detail.booking.depositStatus,
            amountCharged:
                detail.payments.find(
                    (p) => p.status === 'succeeded' || p.status === 'refunded',
                )?.amount ?? null,
            rentalAmount: detail.booking.rentalAmount,
            taxAmount: detail.booking.taxAmount,
            depositAmount: detail.booking.depositAmount,
            currency: detail.booking.currency,
            cancellationFeeBps: detail.booking.cancellationFeeBps,
            paymentDeadlineAt: detail.booking.paymentDeadlineAt,
            cancelledAt: detail.booking.cancelledAt,
            cancelledBy: detail.booking.cancelledBy,
            cancellationReason: detail.booking.cancellationReason,
            pickedUpAt: detail.booking.pickedUpAt,
            completedAt: detail.booking.completedAt,
            createdAt: detail.booking.createdAt,
            payments: detail.payments.map((payment) => ({
                id: payment.id,
                status: payment.status,
                amount: payment.amount,
                failureCode: payment.failureCode,
                providerOrderId: payment.providerOrderId,
                paidAt: payment.paidAt,
                createdAt: payment.createdAt,
            })),
            refunds: detail.refunds,
        };
    }

    /*
     * Support cancel. Unpaid rows cancel free with audit. Confirmed before
     * start reuses PaymentsService.refundCancellation money rules with the
     * admin as cancelledBy. Active and later statuses are refused.
     */
    async cancelBooking(
        actorId: string,
        bookingId: string,
        reason?: string,
    ): Promise<AdminBookingDetail> {
        const trimmed = reason?.trim() ? reason.trim() : null;
        const unpaid = await this.database.transaction(async (tx) => {
            const locked = await this.ops.lockBooking(bookingId, tx);
            if (!locked) throw new NotFoundError('Booking not found');
            if (
                UNPAID_STATUSES.includes(
                    locked.status as (typeof UNPAID_STATUSES)[number],
                )
            ) {
                const updated = await this.ops.replaceBookingStatus(
                    bookingId,
                    [...UNPAID_STATUSES],
                    {
                        status: 'cancelled',
                        cancelledAt: new Date(),
                        cancelledBy: actorId,
                        cancellationReason: trimmed,
                    },
                    tx,
                );
                if (!updated)
                    throw new ConflictError('Booking cannot be cancelled');
                await this.ops.insertAudit(
                    actorId,
                    'booking.admin_cancelled',
                    'booking',
                    bookingId,
                    trimmed ? { reason: trimmed } : null,
                    tx,
                );
                return { kind: 'unpaid' as const };
            }
            if (locked.status === 'cancelled') {
                return { kind: 'done' as const };
            }
            if (
                locked.status === 'confirmed' &&
                locked.pickedUpAt === null &&
                locked.startTime.getTime() > Date.now()
            ) {
                return {
                    kind: 'paid' as const,
                    customerId: locked.customerId,
                };
            }
            throw new ConflictError('Booking cannot be cancelled');
        });
        if (unpaid.kind === 'paid') {
            await this.payments.refundCancellation(
                unpaid.customerId,
                bookingId,
                trimmed,
                actorId,
            );
            await this.database.transaction((tx) =>
                this.ops.insertAudit(
                    actorId,
                    'booking.admin_cancelled',
                    'booking',
                    bookingId,
                    trimmed ? { reason: trimmed } : null,
                    tx,
                ),
            );
        }
        this.logger.info({ bookingId }, 'Admin cancelled booking');
        return this.getBooking(bookingId);
    }

    async listPayments(
        query: ListAdminPaymentsQueryDto,
    ): Promise<AdminListPage<AdminPaymentListItem>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_PAYMENT_SORT_FIELDS,
            'createdAt',
        );
        const { rows, total } = await this.ops.listPayments({
            status: query.status,
            bookingId: query.bookingId,
            customerId: query.customerId,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(
            rows.map((row) => ({
                id: row.payment.id,
                bookingId: row.payment.bookingId,
                customerId: row.customerId,
                bookingStatus: row.bookingStatus,
                status: row.payment.status,
                amount: row.payment.amount,
                currency: row.payment.currency,
                failureCode: row.payment.failureCode,
                providerOrderId: row.payment.providerOrderId,
                providerPaymentId: row.payment.providerPaymentId,
                paidAt: row.payment.paidAt,
                createdAt: row.payment.createdAt,
            })),
            total,
            list.page,
            list.limit,
        );
    }

    async getPayment(paymentId: string): Promise<AdminPaymentDetail> {
        const detail = await this.ops.findPaymentDetail(paymentId);
        if (!detail) throw new NotFoundError('Payment not found');
        return {
            id: detail.payment.id,
            bookingId: detail.payment.bookingId,
            customerId: detail.customerId,
            bookingStatus: detail.bookingStatus,
            status: detail.payment.status,
            amount: detail.payment.amount,
            currency: detail.payment.currency,
            failureCode: detail.payment.failureCode,
            providerOrderId: detail.payment.providerOrderId,
            providerPaymentId: detail.payment.providerPaymentId,
            paidAt: detail.payment.paidAt,
            createdAt: detail.payment.createdAt,
            refunds: detail.refunds,
        };
    }

    async listPayouts(
        query: ListAdminPayoutsQueryDto,
    ): Promise<AdminListPage<AdminPayoutListItem>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_PAYOUT_SORT_FIELDS,
            'createdAt',
        );
        const { rows, total } = await this.ops.listPayouts({
            status: query.status,
            ownerId: query.ownerId,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(
            rows.map((row) => ({
                id: row.id,
                ownerId: row.ownerId,
                amount: row.amount,
                status: row.status,
                eligibleAt: row.eligibleAt,
                paidAt: row.paidAt,
                periodStart: row.periodStart,
                periodEnd: row.periodEnd,
                providerPayoutIdPresent: Boolean(row.providerPayoutId),
                createdAt: row.createdAt,
            })),
            total,
            list.page,
            list.limit,
        );
    }

    async getPlatformSettings(): Promise<AdminPlatformSettingsView> {
        const row = await this.ops.getPlatformSettings();
        if (!row) throw new NotFoundError('Platform settings not found');
        return this.toSettingsView(row);
    }

    /*
     * Patches store-only settings. commission_bps may be written but is not
     * deducted — FUTURE(HAP-commission). Empty body is a validation error.
     */
    async patchPlatformSettings(
        actorId: string,
        body: PatchPlatformSettingsRequestDto,
    ): Promise<AdminPlatformSettingsView> {
        const patch: Record<string, number | boolean | null> = {};
        if (body.cancellationFeeBps !== undefined)
            patch.cancellationFeeBps = body.cancellationFeeBps;
        if (body.commissionBps !== undefined)
            patch.commissionBps = body.commissionBps;
        if (body.paymentDeadlineMinutes !== undefined)
            patch.paymentDeadlineMinutes = body.paymentDeadlineMinutes;
        if (body.ownerApprovalDeadlineMinutes !== undefined)
            patch.ownerApprovalDeadlineMinutes =
                body.ownerApprovalDeadlineMinutes;
        if (body.disputeWindowDays !== undefined)
            patch.disputeWindowDays = body.disputeWindowDays;
        if (body.kycRetentionYears !== undefined)
            patch.kycRetentionYears = body.kycRetentionYears;
        if (body.accountErasurePolicyConfirmed !== undefined)
            patch.accountErasurePolicyConfirmed =
                body.accountErasurePolicyConfirmed;
        if (Object.keys(patch).length === 0) {
            throw new ValidationError('No settings fields to update');
        }
        const row = await this.database.transaction((tx) =>
            this.ops.patchPlatformSettings(patch, actorId, tx),
        );
        if (!row) throw new NotFoundError('Platform settings not found');
        this.logger.info(
            { keys: Object.keys(patch) },
            'Platform settings patched',
        );
        return this.toSettingsView(row);
    }

    async listTaxRules() {
        return this.ops.listTaxRules();
    }

    dashboard(): Promise<AdminDashboardCounters> {
        return this.ops.dashboardCounters();
    }

    private toSettingsView(row: {
        cancellationFeeBps: number;
        commissionBps: number | null;
        paymentDeadlineMinutes: number;
        ownerApprovalDeadlineMinutes: number;
        disputeWindowDays: number;
        kycRetentionYears: number;
        accountErasurePolicyConfirmed: boolean;
        requiredVehicleDocumentTypes: string[];
        requiredCommercialVehicleDocumentTypes: string[];
        updatedAt: Date;
    }): AdminPlatformSettingsView {
        return {
            cancellationFeeBps: row.cancellationFeeBps,
            commissionBps: row.commissionBps,
            commissionReserved: true,
            paymentDeadlineMinutes: row.paymentDeadlineMinutes,
            ownerApprovalDeadlineMinutes: row.ownerApprovalDeadlineMinutes,
            disputeWindowDays: row.disputeWindowDays,
            kycRetentionYears: row.kycRetentionYears,
            accountErasurePolicyConfirmed: row.accountErasurePolicyConfirmed,
            requiredVehicleDocumentTypes: row.requiredVehicleDocumentTypes,
            requiredCommercialVehicleDocumentTypes:
                row.requiredCommercialVehicleDocumentTypes,
            updatedAt: row.updatedAt,
        };
    }
}
