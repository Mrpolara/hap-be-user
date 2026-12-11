// src/database/types/enums.ts

import type {
    bookingStatusEnum,
    userRoleEnum,
    userStatusEnum,
    verificationStatusEnum,
    documentStatusEnum,
    documentTypeEnum,
    fuelTypeEnum,
    payoutStatusEnum,
    paymentStatusEnum,
    transmissionEnum,
    vehicleStatusEnum,
    vehicleTypeEnum,
} from '@/database/schema/enums';

export type BookingStatus = (typeof bookingStatusEnum.enumValues)[number];

export type DocumentStatus = (typeof documentStatusEnum.enumValues)[number];

export type DocumentType = (typeof documentTypeEnum.enumValues)[number];

export type FuelType = (typeof fuelTypeEnum.enumValues)[number];

export type PaymentStatus = (typeof paymentStatusEnum.enumValues)[number];

export type PayoutStatus = (typeof payoutStatusEnum.enumValues)[number];

export type Transmission = (typeof transmissionEnum.enumValues)[number];

export type VehicleStatus = (typeof vehicleStatusEnum.enumValues)[number];

export type VehicleType = (typeof vehicleTypeEnum.enumValues)[number];

export type VerificationStatus =
    (typeof verificationStatusEnum.enumValues)[number];

export type UserRole = (typeof userRoleEnum.enumValues)[number];

export type UserStatus = (typeof userStatusEnum.enumValues)[number];
