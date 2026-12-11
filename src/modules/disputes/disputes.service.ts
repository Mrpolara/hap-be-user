import { Injectable } from '@nestjs/common';

import {
    ConflictError,
    DomainException,
    NotFoundError,
    PersistenceInvariantException,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import { fromPaise, toPaise } from '@/common/money/paise';
import { depositReleasePaise, ownerPayoutPaise } from '@/common/money/payout';
import { postgresUniqueViolation } from '@/common/persistence/postgres-error';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { Booking } from '@/database/types';

import { toDisputeView, type DisputeView } from './dispute.mapper';
import { DisputesRepository } from './disputes.repository';
import {
    ADMIN_DISPUTE_SORT_FIELDS,
    type ListAdminDisputesQueryDto,
} from './dto/list-admin-disputes.query.dto';
import { OpenDisputeRequestDto } from './dto/open-dispute.request.dto';
import { ResolveDisputeRequestDto } from './dto/resolve-dispute.request.dto';

/*
 * Owner disputes and admin resolution. Opening inserts the one open row for
 * the booking while that booking is locked, which freezes deposit release and
 * payout creation. Resolving records the money impact and leaves the booking
 * completed so those jobs can run again.
 */
@Injectable()
export class DisputesService {
    constructor(
        private readonly database: DatabaseTransaction,
        private readonly disputes: DisputesRepository,
    ) {}

    /*
     * Admin queue with search, whitelist sort, filters, and page totals.
     * Omitting status returns open disputes. Evidence ids stay document refs.
     */
    async list(
        query: ListAdminDisputesQueryDto,
    ): Promise<AdminListPage<DisputeView>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_DISPUTE_SORT_FIELDS,
            'openedAt',
        );
        const { rows, total } = await this.disputes.list({
            status: query.status ?? 'open',
            bookingId: query.bookingId,
            openedBy: query.openedBy,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(
            rows.map((row) => toDisputeView(row)),
            total,
            list.page,
            list.limit,
        );
    }

    /*
     * Owner opens one dispute after completion, while the snapshotted window
     * is still open. The booking lock is held across the checks and the
     * insert. A payout item or an existing dispute row rejects the open.
     * Customers are rejected by the owner role before this method runs.
     */
    async open(
        ownerId: string,
        bookingId: string,
        body: OpenDisputeRequestDto,
    ): Promise<DisputeView> {
        const reason = body.reason.trim();
        if (!reason) throw new ValidationError('Dispute reason is required');
        const evidenceDocumentIds = [
            ...new Set(body.evidenceDocumentIds ?? []),
        ];
        try {
            return await this.database.transaction(async (tx) => {
                const booking = await this.disputes.lockBooking(bookingId, tx);
                if (!booking) throw new NotFoundError('Booking not found');
                const vehicle = await this.disputes.vehicleOwner(
                    booking.vehicleId,
                    tx,
                );
                if (!vehicle || vehicle.ownerId !== ownerId) {
                    throw new NotFoundError('Booking not found');
                }
                if (booking.status !== 'completed' || !booking.completedAt) {
                    throw new ConflictError('Dispute cannot be opened');
                }
                if (
                    !(await this.disputes.disputeWindowOpen(
                        booking.id,
                        new Date(),
                        tx,
                    ))
                ) {
                    throw new ConflictError('Dispute window has closed');
                }
                if (await this.disputes.findByBooking(booking.id, tx)) {
                    throw new ConflictError(
                        'A dispute already exists for this booking',
                    );
                }
                if (await this.disputes.findPayoutItem(booking.id, tx)) {
                    throw new ConflictError('Dispute cannot be opened');
                }
                if (evidenceDocumentIds.length > 0) {
                    const owned = await this.disputes.countOwnedDocuments(
                        ownerId,
                        evidenceDocumentIds,
                        tx,
                    );
                    if (owned !== evidenceDocumentIds.length) {
                        throw new ValidationError(
                            'Evidence document is not owned by the owner',
                        );
                    }
                }
                const created = await this.disputes.insertOpen(
                    {
                        bookingId: booking.id,
                        openedBy: ownerId,
                        reason,
                        evidenceDocumentIds,
                    },
                    tx,
                );
                return toDisputeView(created);
            });
        } catch (error: unknown) {
            if (error instanceof DomainException) throw error;
            if (postgresUniqueViolation(error) === 'disputes_booking_id_idx') {
                throw new ConflictError(
                    'A dispute already exists for this booking',
                );
            }
            throw error;
        }
    }

    /*
     * Admin resolve. The booking is locked first, then the dispute, so this
     * cannot interleave with payout creation. Omitted amounts stay null and
     * mean no damage. A withhold is refused once the deposit is no longer
     * held. The booking status is not changed.
     */
    async resolve(
        adminId: string,
        disputeId: string,
        body: ResolveDisputeRequestDto,
    ): Promise<DisputeView> {
        const resolution = body.resolution.trim();
        if (!resolution) {
            throw new ValidationError('Dispute resolution is required');
        }
        return this.database.transaction(async (tx) => {
            const peek = await this.disputes.findById(disputeId, tx);
            if (!peek) throw new NotFoundError('Dispute not found');
            const booking = await this.disputes.lockBooking(peek.bookingId, tx);
            if (!booking) throw new PersistenceInvariantException();
            const dispute = await this.disputes.lockById(disputeId, tx);
            if (!dispute) throw new PersistenceInvariantException();
            if (dispute.status !== 'open') {
                throw new ConflictError('Dispute is already resolved');
            }
            const impact = this.impact(booking, body);
            const resolved = await this.disputes.markResolved(
                dispute.id,
                {
                    resolvedBy: adminId,
                    resolvedAt: new Date(),
                    resolution,
                    depositWithheldAmount: impact.depositWithheldAmount,
                    payoutAdjustmentAmount: impact.payoutAdjustmentAmount,
                },
                tx,
            );
            if (!resolved) {
                throw new ConflictError('Dispute is already resolved');
            }
            return toDisputeView(resolved);
        });
    }

    /*
     * Checks the two admin amounts against the booking snapshots. Null means
     * the field was omitted. Withheld deposit is not added to the rental.
     */
    private impact(
        booking: Booking,
        body: ResolveDisputeRequestDto,
    ): {
        depositWithheldAmount: string | null;
        payoutAdjustmentAmount: string | null;
    } {
        const depositWithheldAmount =
            body.depositWithheldAmount === undefined
                ? null
                : fromPaise(toPaise(body.depositWithheldAmount));
        const payoutAdjustmentAmount =
            body.payoutAdjustmentAmount === undefined
                ? null
                : fromPaise(toPaise(body.payoutAdjustmentAmount));
        if (
            depositWithheldAmount !== null &&
            toPaise(depositWithheldAmount) > 0n &&
            booking.depositStatus !== 'held'
        ) {
            throw new ConflictError('Deposit cannot be withheld');
        }
        depositReleasePaise({
            depositAmount: booking.depositAmount,
            depositWithheldAmount,
        });
        ownerPayoutPaise({
            rentalAmount: booking.rentalAmount,
            payoutAdjustmentAmount,
        });
        return { depositWithheldAmount, payoutAdjustmentAmount };
    }
}
