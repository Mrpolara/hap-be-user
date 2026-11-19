import type {
    Vehicle,
    VehicleDocument,
    VehicleExtraFeature,
    VehicleImage,
} from '@/database/types';

/*
 * Owner and admin read model for one vehicle.
 * documentNumber is already masked by the caller. This mapper does not read
 * ciphertext and does not pass the generated registration key through.
 */
export type OwnerVehicleImageView = {
    id: string;
    vehicleId: string;
    storageKey: string;
    sortOrder: number;
    isPrimary: boolean;
    createdAt: Date;
};

export type OwnerVehicleDocumentView = {
    id: string;
    vehicleId: string;
    documentType: VehicleDocument['documentType'];
    documentNumber: string | null;
    storageKey: string;
    status: VehicleDocument['status'];
    rejectionReason: string | null;
    verifiedAt: Date | null;
    reviewedAt: Date | null;
    expiresAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
};

export type OwnerVehicleFeatureView = {
    id: string;
    vehicleId: string;
    extraFeatureId: string;
    maxQuantity: number;
    isAvailable: boolean;
    isMandatory: boolean;
    price: string;
    createdAt: Date;
    updatedAt: Date;
};

export type OwnerVehicleView = {
    id: string;
    ownerId: string;
    brand: string;
    model: string;
    registrationNumber: string;
    manufacturingYear: number;
    seatingCapacity: number;
    status: Vehicle['status'];
    color: string;
    dailyRate: string;
    securityDeposit: string;
    latitude: string | null;
    longitude: string | null;
    commercialUse: boolean;
    submittedAt: Date | null;
    reviewedAt: Date | null;
    reviewedBy: string | null;
    rejectionReason: string | null;
    vehicleType: Vehicle['vehicleType'];
    transmission: Vehicle['transmission'];
    fuelType: Vehicle['fuelType'];
    area: string;
    cityId: string | null;
    createdAt: Date;
    updatedAt: Date;
    images: OwnerVehicleImageView[];
    documents: OwnerVehicleDocumentView[];
    features: OwnerVehicleFeatureView[];
};

export function toOwnerVehicleImageView(
    image: VehicleImage,
): OwnerVehicleImageView {
    return {
        id: image.id,
        vehicleId: image.vehicleId,
        storageKey: image.storageKey,
        sortOrder: image.sortOrder,
        isPrimary: image.isPrimary,
        createdAt: image.createdAt,
    };
}

export function toOwnerVehicleDocumentView(
    document: VehicleDocument,
    documentNumber: string | null,
): OwnerVehicleDocumentView {
    return {
        id: document.id,
        vehicleId: document.vehicleId,
        documentType: document.documentType,
        documentNumber,
        storageKey: document.storageKey,
        status: document.status,
        rejectionReason: document.rejectionReason,
        verifiedAt: document.verifiedAt,
        reviewedAt: document.reviewedAt,
        expiresAt: document.expiresAt,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
    };
}

export function toOwnerVehicleFeatureView(
    feature: VehicleExtraFeature,
): OwnerVehicleFeatureView {
    return {
        id: feature.id,
        vehicleId: feature.vehicleId,
        extraFeatureId: feature.extraFeatureId,
        maxQuantity: feature.maxQuantity,
        isAvailable: feature.isAvailable,
        isMandatory: feature.isMandatory,
        price: feature.price,
        createdAt: feature.createdAt,
        updatedAt: feature.updatedAt,
    };
}

export function toOwnerVehicleView(input: {
    vehicle: Vehicle;
    images: VehicleImage[];
    documents: OwnerVehicleDocumentView[];
    features: VehicleExtraFeature[];
}): OwnerVehicleView {
    const { vehicle } = input;
    return {
        id: vehicle.id,
        ownerId: vehicle.ownerId,
        brand: vehicle.brand,
        model: vehicle.model,
        registrationNumber: vehicle.registrationNumber,
        manufacturingYear: vehicle.manufacturingYear,
        seatingCapacity: vehicle.seatingCapacity,
        status: vehicle.status,
        color: vehicle.color,
        dailyRate: vehicle.dailyRate,
        securityDeposit: vehicle.securityDeposit,
        latitude: vehicle.latitude,
        longitude: vehicle.longitude,
        commercialUse: vehicle.commercialUse,
        submittedAt: vehicle.submittedAt,
        reviewedAt: vehicle.reviewedAt,
        reviewedBy: vehicle.reviewedBy,
        rejectionReason: vehicle.rejectionReason,
        vehicleType: vehicle.vehicleType,
        transmission: vehicle.transmission,
        fuelType: vehicle.fuelType,
        area: vehicle.area,
        cityId: vehicle.cityId,
        createdAt: vehicle.createdAt,
        updatedAt: vehicle.updatedAt,
        images: input.images.map(toOwnerVehicleImageView),
        documents: input.documents,
        features: input.features.map(toOwnerVehicleFeatureView),
    };
}
