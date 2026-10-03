// src/database/types/enums.ts

import type {
    bookingStatusEnum,
    customerAccountStatusEnum,
    documentStatusEnum,
    documentTypeEnum,
    fuelTypeEnum,
    ownerStatusEnum,
    payoutStatusEnum,
    paymentStatusEnum,
    priceUnitEnum,
    transmissionEnum,
    vehicleStatusEnum,
    vehicleTypeEnum,
    customerKycStatusEnum,
} from '@/database/schema/enums';

export type BookingStatus = (typeof bookingStatusEnum.enumValues)[number];

export type CustomerStatus =
    (typeof customerAccountStatusEnum.enumValues)[number];

export type DocumentStatus = (typeof documentStatusEnum.enumValues)[number];

export type DocumentType = (typeof documentTypeEnum.enumValues)[number];

export type FuelType = (typeof fuelTypeEnum.enumValues)[number];

export type OwnerStatus = (typeof ownerStatusEnum.enumValues)[number];

export type PaymentStatus = (typeof paymentStatusEnum.enumValues)[number];

export type PayoutStatus = (typeof payoutStatusEnum.enumValues)[number];

export type PriceUnit = (typeof priceUnitEnum.enumValues)[number];

export type Transmission = (typeof transmissionEnum.enumValues)[number];

export type VehicleStatus = (typeof vehicleStatusEnum.enumValues)[number];

export type VehicleType = (typeof vehicleTypeEnum.enumValues)[number];

export type VerificationStatus =
    (typeof customerKycStatusEnum.enumValues)[number];
