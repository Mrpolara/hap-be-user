// src/database/schema/enums.ts

import { pgEnum } from 'drizzle-orm/pg-core';

export const vehicleTypeEnum = pgEnum('vehicle_type', ['moped', 'bike', 'car']);

export const transmissionEnum = pgEnum('transmission', ['manual', 'automatic']);

export const verificationStatusEnum = pgEnum('verification_status', [
    'pending',
    'under_review',
    'verified',
    'rejected',
]);

export const bookingStatusEnum = pgEnum('booking_status', [
    'pending_payment',
    'pending_owner_approval',
    'confirmed',
    'active',
    'completed',
    'cancelled',
    'rejected',
    'expired',
]);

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
export const vehicleDocumentTypeEnum = pgEnum('vehicle_document_type', [
    'rc',
    'insurance',
    'puc',
    'commercial_permit',
]);
