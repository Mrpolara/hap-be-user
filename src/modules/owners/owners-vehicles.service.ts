import { Injectable } from '@nestjs/common';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';

import type { CreateOwnerVehicleRequestDto } from './dto/request/create-owner-vehicle.request.dto';
import type { UpdateOwnerVehicleRequestDto } from './dto/request/update-owner-vehicle.request.dto';
import type { OwnerVehicleFeatureRequestDto } from './dto/request/replace-owner-vehicle-features.request.dto';
import type { VehicleUploadPurpose } from '@/integrations/firebase/firebase-storage.service';
import { maskDocumentNumber } from '@/common/security/mask-document-number';
import { OwnersVehiclesRepository } from './owners-vehicles.repository';

@Injectable()
export class OwnersVehiclesService {
    constructor(
        private readonly repository: OwnersVehiclesRepository,
        private readonly storage: FirebaseStorageService,
    ) {}

    async create(ownerId: string, data: CreateOwnerVehicleRequestDto) {
        return this.repository.create({
            ownerId,
            ...data,
            latitude: String(data.latitude),
            longitude: String(data.longitude),
        });
    }

    async findOwned(ownerId: string, vehicleId: string) {
        const vehicle = await this.repository.findOwned(vehicleId, ownerId);
        if (!vehicle) throw new NotFoundError('Vehicle not found');
        return vehicle;
    }

    async issueUpload(
        ownerId: string,
        vehicleId: string,
        purpose: VehicleUploadPurpose,
        contentType: string,
    ) {
        await this.findOwned(ownerId, vehicleId);
        return this.storage.issueVehicleUpload(
            ownerId,
            vehicleId,
            purpose,
            contentType,
        );
    }

    async update(
        ownerId: string,
        vehicleId: string,
        data: UpdateOwnerVehicleRequestDto,
    ) {
        const vehicle = await this.findOwned(ownerId, vehicleId);
        if (
            !['draft', 'rejected', 'active', 'inactive'].includes(
                vehicle.status,
            )
        )
            throw new ValidationError(
                'Vehicle cannot be edited while under review',
            );
        const updated = await this.repository.updateOwned(vehicleId, ownerId, {
            ...data,
            latitude:
                data.latitude === undefined ? undefined : String(data.latitude),
            longitude:
                data.longitude === undefined
                    ? undefined
                    : String(data.longitude),
        });
        if (!updated) throw new NotFoundError('Vehicle not found');
        if (
            vehicle.status === 'active' &&
            data.registrationNumber !== undefined
        )
            return this.repository.updateOwned(vehicleId, ownerId, {
                status: 'pending_verification',
                submittedAt: new Date(),
                reviewedAt: null,
                reviewedBy: null,
                rejectionReason: null,
            });
        return updated;
    }

    async addImage(
        ownerId: string,
        vehicleId: string,
        storageKey: string,
        isPrimary = false,
    ) {
        await this.findOwned(ownerId, vehicleId);
        await this.storage.validateVehicleObject(
            ownerId,
            vehicleId,
            storageKey,
            'image',
        );
        return this.repository.addImage(vehicleId, storageKey, isPrimary);
    }

    async addDocument(
        ownerId: string,
        vehicleId: string,
        data: {
            documentType: 'rc' | 'insurance' | 'puc' | 'commercial_permit';
            storageKey: string;
            documentNumber?: string;
            expiresAt?: string;
        },
    ) {
        const vehicle = await this.findOwned(ownerId, vehicleId);
        await this.storage.validateVehicleObject(
            ownerId,
            vehicleId,
            data.storageKey,
            'document',
        );
        const document = await this.repository.addDocument({
            vehicleId,
            documentType: data.documentType,
            storageKey: data.storageKey,
            documentNumber: data.documentNumber ?? null,
            expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        });
        document.documentNumber = maskDocumentNumber(document.documentNumber);
        if (vehicle.status === 'active')
            await this.repository.updateOwned(vehicleId, ownerId, {
                status: 'pending_verification',
                submittedAt: new Date(),
                reviewedAt: null,
                reviewedBy: null,
                rejectionReason: null,
            });
        return document;
    }

    async submit(ownerId: string, vehicleId: string) {
        const vehicle = await this.findOwned(ownerId, vehicleId);
        if (!['draft', 'rejected'].includes(vehicle.status))
            throw new ValidationError('Vehicle cannot be submitted');
        const artifacts = await this.repository.findArtifacts(vehicleId);
        if (!artifacts.images.some((image) => image.isPrimary))
            throw new ValidationError('A primary vehicle image is required');
        const required = ['rc', 'insurance', 'puc'];
        if (vehicle.commercialUse) required.push('commercial_permit');
        if (
            required.some(
                (type) =>
                    !artifacts.documents.some(
                        (document) =>
                            document.documentType === type &&
                            ['pending', 'under_review', 'verified'].includes(
                                document.status,
                            ) &&
                            (!document.expiresAt ||
                                document.expiresAt > new Date()),
                    ),
            )
        )
            throw new ValidationError('Required vehicle documents are missing');
        return this.repository.updateOwned(vehicleId, ownerId, {
            status: 'pending_verification',
            submittedAt: new Date(),
            reviewedAt: null,
            reviewedBy: null,
            rejectionReason: null,
        });
    }

    async setStatus(
        ownerId: string,
        vehicleId: string,
        status: 'active' | 'inactive',
    ) {
        const vehicle = await this.findOwned(ownerId, vehicleId);
        if (!(
            (vehicle.status === 'active' && status === 'inactive') ||
            (vehicle.status === 'inactive' && status === 'active')
        ))
            throw new ValidationError('Vehicle status transition is invalid');
        return this.repository.updateOwned(vehicleId, ownerId, { status });
    }

    async createBlock(
        ownerId: string,
        vehicleId: string,
        startsAt: string,
        endsAt: string,
        reason?: string,
    ) {
        await this.findOwned(ownerId, vehicleId);
        const start = new Date(startsAt);
        const end = new Date(endsAt);
        if (end <= start)
            throw new ValidationError('Block end must be after start');
        return this.repository.createBlock(
            vehicleId,
            ownerId,
            start,
            end,
            reason,
        );
    }

    async listBlocks(ownerId: string, vehicleId: string) {
        await this.findOwned(ownerId, vehicleId);
        return this.repository.listBlocks(vehicleId);
    }

    async deleteBlock(ownerId: string, vehicleId: string, blockId: string) {
        await this.findOwned(ownerId, vehicleId);
        const block = await this.repository.deleteBlock(vehicleId, blockId);
        if (!block) throw new NotFoundError('Availability block not found');
    }

    async deleteImage(ownerId: string, vehicleId: string, imageId: string) {
        await this.findOwned(ownerId, vehicleId);
        const image = await this.repository.deleteImage(vehicleId, imageId);
        if (!image) throw new NotFoundError('Vehicle image not found');
    }

    async setPrimaryImage(ownerId: string, vehicleId: string, imageId: string) {
        await this.findOwned(ownerId, vehicleId);
        const image = await this.repository.setPrimaryImage(vehicleId, imageId);
        if (!image) throw new NotFoundError('Vehicle image not found');
        return image;
    }

    async replaceFeatures(
        ownerId: string,
        vehicleId: string,
        features: OwnerVehicleFeatureRequestDto[],
    ) {
        await this.findOwned(ownerId, vehicleId);
        const ids = features.map((feature) => feature.extraFeatureId);
        if (ids.length !== new Set(ids).size)
            throw new ValidationError('Features must be unique');
        const result = await this.repository.replaceFeatures(
            vehicleId,
            features.map((feature) => ({ vehicleId, ...feature })),
        );
        if (!result)
            throw new ValidationError('Feature is inactive or missing');
        return result;
    }

    async listBookings(ownerId: string) {
        return this.repository.listBookings(ownerId);
    }
}
