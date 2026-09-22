// src/database/schema/enums.ts

import { pgEnum } from 'drizzle-orm/pg-core';

export const otpPurposeEnum = pgEnum('otp_purpose', ['sign_in', 'link_phone']);

export const priceUnitEnum = pgEnum('price_unit', ['hour', 'day', 'ride']);

export const vehicleTypeEnum = pgEnum('vehicle_type', ['moped', 'bike', 'car']);

export const transmissionEnum = pgEnum('transmission', ['manual', 'automatic']);

export const authProviderEnum = pgEnum('auth_provider', [
    'phone',
    'google',
    'apple',
    'facebook',
    'microsoft',
]);

export const customerStatusEnum = pgEnum('customer_status', [
    'pending',
    'active',
    'suspended',
]);

export const ownerStatusEnum = pgEnum('owner_status', [
    'pending',
    'active',
    'suspended',
]);

export const verificationStatusEnum = pgEnum('verification_status', [
    'pending',
    'under_review',
    'verified',
    'rejected',
]);

export const bookingStatusEnum = pgEnum('booking_status', [
    'available',
    'pending',
    'confirmed',
    'active',
    'completed',
    'rejected',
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
