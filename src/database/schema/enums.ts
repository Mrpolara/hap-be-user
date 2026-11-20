/*
 * Postgres enums that encode product rules.
 * no_show and disputed were added after the baseline. no_show means a paid
 * booking whose start passed with no check-in. disputed does not hold
 * inventory. Phase 6 does not move a booking into disputed: an open disputes
 * row freezes payout and deposit while the booking stays completed, which is
 * what those jobs select.
 */
import { pgEnum } from 'drizzle-orm/pg-core';

export const vehicleTypeEnum = pgEnum('vehicle_type', ['moped', 'bike', 'car']);

export const transmissionEnum = pgEnum('transmission', ['manual', 'automatic']);

export const verificationStatusEnum = pgEnum('verification_status', [
    'pending',
    'under_review',
    'verified',
    'rejected',
]);

/*
 * Inventory-holding statuses used by the booking exclusion constraint are
 * pending_payment, pending_owner_approval, confirmed, and active.
 */
export const bookingStatusEnum = pgEnum('booking_status', [
    'pending_payment',
    'pending_owner_approval',
    'confirmed',
    'active',
    'completed',
    'cancelled',
    'rejected',
    'expired',
    'no_show',
    'disputed',
]);

/*
 * Deposit ledger state. uncollected until capture. held after capture.
 * released when the release job finishes. A zero deposit or a fully withheld
 * deposit records no refund row. no_show stays held. An open dispute blocks
 * the job. The booking status stays completed.
 */
export const depositStatusEnum = pgEnum('deposit_status', [
    'uncollected',
    'held',
    'released',
]);

/*
 * Refund line kinds. rental_tax is the rental and tax refund after the
 * snapshotted cancellation fee. deposit is never folded into that fee.
 */
export const refundKindEnum = pgEnum('refund_kind', ['rental_tax', 'deposit']);

export const refundStatusEnum = pgEnum('refund_status', [
    'pending',
    'succeeded',
    'failed',
]);

/*
 * Open blocks deposit release and payout creation. Resolved allows both.
 * Null money columns on a resolved row mean no damage.
 */
export const disputeStatusEnum = pgEnum('dispute_status', ['open', 'resolved']);

export const paymentStatusEnum = pgEnum('payment_status', [
    'pending',
    'processing',
    'succeeded',
    'failed',
    'refunded',
]);

export const payoutStatusEnum = pgEnum('payout_status', [
    'pending',
    'processing',
    'paid',
    'failed',
]);

export const documentTypeEnum = pgEnum('document_type', [
    'identity',
    'driving_license',
    'address_proof',
    'other',
]);

export const documentStatusEnum = pgEnum('document_status', [
    'superseded',
    'pending',
    'under_review',
    'verified',
    'rejected',
]);

/*
 * Owner fleet lifecycle.
 * draft or rejected is submitted to pending_verification.
 * Admin review is the only path from that queue to active or rejected.
 * After approval the owner may toggle only active and inactive.
 */
export const vehicleStatusEnum = pgEnum('vehicle_status', [
    'draft',
    'pending_verification',
    'active',
    'inactive',
    'rejected',
]);

export const fuelTypeEnum = pgEnum('fuel_type', [
    'petrol',
    'diesel',
    'cng',
    'lpg',
    'electric',
    'hybrid',
]);

export const userStatusEnum = pgEnum('user_status', ['active', 'suspended']);
export const userRoleEnum = pgEnum('user_role', [
    'customer',
    'owner',
    'sub_admin',
    'platform_admin',
]);
/*
 * Legal vehicle document types.
 * rc, insurance, puc, and commercial_permit are the extensible set.
 * Which of them are required for a listing lives in platform_settings,
 * not in a service-side array. Adding a value here does not by itself
 * change the legal list.
 */
export const vehicleDocumentTypeEnum = pgEnum('vehicle_document_type', [
    'rc',
    'insurance',
    'puc',
    'commercial_permit',
]);
