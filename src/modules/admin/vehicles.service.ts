import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { maskStoredDocumentNumber } from '@/common/security/document-number-cipher';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type {
    Vehicle,
    VehicleDocument,
    VehicleExtraFeature,
    VehicleImage,
} from '@/database/types';
import {
    toOwnerVehicleDocumentView,
    toOwnerVehicleView,
    type OwnerVehicleView,
} from '@/modules/owners/owner-vehicle.mapper';
import {
    hasPrimaryImage,
    hasRequiredDocuments,
    requiredTypesFor,
} from '@/modules/owners/required-vehicle-documents';

import { AdminVehiclesRepository } from './admin-vehicles.repository';

/*
 * Admin vehicle review.
 * Approval checks the configured legal packet, then commits active plus the
 * audit row. Rejection requires a reason and commits rejected plus the audit row.
 * Returned document numbers are masked. Ciphertext is not part of the response.
 */
@Injectable()
export class VehiclesService {
    constructor(
        private readonly vehicles: AdminVehiclesRepository,
        private readonly database: DatabaseTransaction,
        private readonly config: ConfigService,
    ) {}

    /*
     * Pending queue. Each row is the owner read model with masked documents.
     */
    async listPending(): Promise<OwnerVehicleView[]> {
        const rows = await this.vehicles.listPending();
        const artifacts = await this.vehicles.artifactsFor(
            rows.map((vehicle) => vehicle.id),
        );
        return rows.map((vehicle) =>
            this.toView(
                vehicle,
                artifacts.images.filter(
                    (image) => image.vehicleId === vehicle.id,
                ),
                artifacts.documents.filter(
                    (document) => document.vehicleId === vehicle.id,
                ),
                artifacts.features.filter(
                    (feature) => feature.vehicleId === vehicle.id,
                ),
            ),
        );
    }

    /*
     * Activates one pending vehicle when the configured legal list and a
     * primary image are present. The status change and vehicle.approved audit
     * commit together. A second review of the same vehicle is not found.
     */
    approve(actorId: string, vehicleId: string) {
        return this.database.transaction(async (tx) => {
            const vehicle = await this.vehicles.lockById(vehicleId, tx);
            if (!vehicle || vehicle.status !== 'pending_verification')
                throw new NotFoundError('Vehicle not found');
            const artifacts = await this.vehicles.artifactsFor([vehicleId], tx);
            const config = await this.vehicles.requiredDocumentTypes(tx);
            if (!hasPrimaryImage(artifacts.images))
                throw new ValidationError(
                    'A primary vehicle image is required',
                );
            if (
                !hasRequiredDocuments(
                    requiredTypesFor(vehicle.commercialUse, config),
                    artifacts.documents,
                )
            )
                throw new ValidationError(
                    'Required vehicle documents are missing',
                );
            const updated = await this.vehicles.review(
                actorId,
                vehicleId,
                'active',
                null,
                tx,
            );
            if (!updated) throw new NotFoundError('Vehicle not found');
            return this.toView(
                updated,
                artifacts.images,
                artifacts.documents,
                artifacts.features,
            );
        });
    }

    /*
     * Rejects one pending vehicle. A missing reason is a validation error.
     * The status change and vehicle.rejected audit commit together.
     */
    async reject(actorId: string, vehicleId: string, reason?: string) {
        if (!reason) throw new ValidationError('Rejection reason is required');
        return this.database.transaction(async (tx) => {
            const updated = await this.vehicles.review(
                actorId,
                vehicleId,
                'rejected',
                reason,
                tx,
            );
            if (!updated) throw new NotFoundError('Vehicle not found');
            const artifacts = await this.vehicles.artifactsFor([vehicleId], tx);
            return this.toView(
                updated,
                artifacts.images,
                artifacts.documents,
                artifacts.features,
            );
        });
    }

    private toView(
        vehicle: Vehicle,
        images: VehicleImage[],
        documents: VehicleDocument[],
        features: VehicleExtraFeature[],
    ): OwnerVehicleView {
        const key = this.config.getOrThrow<string>('DOCUMENT_ENCRYPTION_KEY');
        return toOwnerVehicleView({
            vehicle,
            images,
            documents: documents.map((document) =>
                toOwnerVehicleDocumentView(
                    document,
                    maskStoredDocumentNumber(
                        document.documentNumber,
                        document.vehicleId,
                        key,
                    ),
                ),
            ),
            features,
        });
    }
}
