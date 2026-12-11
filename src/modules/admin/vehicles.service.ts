import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import { maskStoredDocumentNumber } from '@/common/security/document-number-cipher';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type {
    Vehicle,
    VehicleDocument,
    VehicleExtraFeature,
    VehicleImage,
    VehicleStatus,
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

import {
    AdminVehiclesRepository,
    type AdminAvailabilityBlock,
} from './admin-vehicles.repository';
import {
    ADMIN_VEHICLE_SORT_FIELDS,
    type ListAdminVehiclesQueryDto,
} from './dto/list-admin-vehicles.query.dto';

export type AdminVehicleDetail = OwnerVehicleView & {
    availabilityBlocks: AdminAvailabilityBlock[];
};

const FORCE_INACTIVE_FROM: VehicleStatus[] = [
    'active',
    'inactive',
    'rejected',
    'draft',
];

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
     * Vehicle queue with search, whitelist sort, filters, and page totals.
     * Omitting status keeps the pending_verification review queue. Each row
     * is the owner read model with masked documents.
     */
    async list(
        query: ListAdminVehiclesQueryDto,
    ): Promise<AdminListPage<OwnerVehicleView>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_VEHICLE_SORT_FIELDS,
            'submittedAt',
        );
        const statuses: VehicleStatus[] = query.status
            ? [query.status]
            : ['pending_verification'];
        const { rows, total } = await this.vehicles.list({
            statuses,
            vehicleType: query.vehicleType,
            ownerId: query.ownerId,
            cityId: query.cityId,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        const artifacts = await this.vehicles.artifactsFor(
            rows.map((vehicle) => vehicle.id),
        );
        const items = rows.map((vehicle) =>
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
        return adminListPage(items, total, list.page, list.limit);
    }

    /*
     * Admin vehicle detail with images, masked docs, features, and blocks.
     * Consistent multi-read uses one transaction so the UI does not see torn state.
     */
    async get(vehicleId: string): Promise<AdminVehicleDetail> {
        return this.database.transaction(async (tx) => {
            const vehicle = await this.vehicles.findById(vehicleId, tx);
            if (!vehicle) throw new NotFoundError('Vehicle not found');
            const artifacts = await this.vehicles.artifactsFor(
                [vehicleId],
                tx,
            );
            const availabilityBlocks = await this.vehicles.availabilityBlocks(
                vehicleId,
                tx,
            );
            return {
                ...this.toView(
                    vehicle,
                    artifacts.images,
                    artifacts.documents,
                    artifacts.features,
                ),
                availabilityBlocks,
            };
        });
    }

    /*
     * Removes a vehicle from discovery by forcing inactive.
     * pending_verification stays on the approve/reject path. Already inactive
     * is idempotent. Draft/rejected/active may be forced inactive for ops.
     */
    async forceInactive(
        actorId: string,
        vehicleId: string,
        reason?: string,
    ): Promise<AdminVehicleDetail> {
        const trimmed = reason?.trim() ? reason.trim() : null;
        return this.database.transaction(async (tx) => {
            const locked = await this.vehicles.lockById(vehicleId, tx);
            if (!locked) throw new NotFoundError('Vehicle not found');
            if (locked.status === 'pending_verification') {
                throw new ConflictError(
                    'Pending vehicles must be approved or rejected',
                );
            }
            if (locked.status === 'inactive') {
                const artifacts = await this.vehicles.artifactsFor(
                    [vehicleId],
                    tx,
                );
                const availabilityBlocks =
                    await this.vehicles.availabilityBlocks(vehicleId, tx);
                return {
                    ...this.toView(
                        locked,
                        artifacts.images,
                        artifacts.documents,
                        artifacts.features,
                    ),
                    availabilityBlocks,
                };
            }
            const updated = await this.vehicles.forceInactive(
                actorId,
                vehicleId,
                trimmed,
                FORCE_INACTIVE_FROM,
                tx,
            );
            if (!updated) throw new ConflictError('Vehicle cannot be inactivated');
            const artifacts = await this.vehicles.artifactsFor(
                [vehicleId],
                tx,
            );
            const availabilityBlocks = await this.vehicles.availabilityBlocks(
                vehicleId,
                tx,
            );
            return {
                ...this.toView(
                    updated,
                    artifacts.images,
                    artifacts.documents,
                    artifacts.features,
                ),
                availabilityBlocks,
            };
        });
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
