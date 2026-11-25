import type { Dispute } from '@/database/types';

export type DisputeView = {
    id: string;
    bookingId: string;
    status: 'open' | 'resolved';
    reason: string | null;
    evidenceDocumentIds: string[];
    openedBy: string | null;
    openedAt: string;
    resolution: string | null;
    resolvedBy: string | null;
    resolvedAt: string | null;
    depositWithheldAmount: string | null;
    payoutAdjustmentAmount: string | null;
};

/*
 * Dispute response. Evidence ids are document refs. Document numbers stay off
 * this payload.
 */
export function toDisputeView(row: Dispute): DisputeView {
    return {
        id: row.id,
        bookingId: row.bookingId,
        status: row.status,
        reason: row.reason,
        evidenceDocumentIds: row.evidenceDocumentIds,
        openedBy: row.openedBy,
        openedAt: row.openedAt.toISOString(),
        resolution: row.resolution,
        resolvedBy: row.resolvedBy,
        resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
        depositWithheldAmount: row.depositWithheldAmount,
        payoutAdjustmentAmount: row.payoutAdjustmentAmount,
    };
}
