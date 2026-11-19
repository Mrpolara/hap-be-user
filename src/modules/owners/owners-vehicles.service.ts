import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
    ConflictError,
    DomainException,
    NotFoundError,
    PersistenceInvariantException,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    postgresExclusionViolation,
    postgresUniqueViolation,
} from '@/common/persistence/postgres-error';
import {
    encryptDocumentNumber,
    maskStoredDocumentNumber,
} from '@/common/security/document-number-cipher';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type {
    NewVehicle,
    Vehicle,
    VehicleDocument,
    VehicleExtraFeature,
    VehicleImage,
} from '@/database/types';
import type { VehicleUploadPurpose } from '@/integrations/firebase/firebase-storage.service';
import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';
import { BookingsRepository } from '@/modules/bookings/bookings.repository';

import type { CreateOwnerVehicleRequestDto } from './dto/request/create-owner-vehicle.request.dto';
import type { UpdateOwnerVehicleRequestDto } from './dto/request/update-owner-vehicle.request.dto';
import type { OwnerVehicleFeatureRequestDto } from './dto/request/replace-owner-vehicle-features.request.dto';
import {
    toOwnerVehicleDocumentView,
    toOwnerVehicleFeatureView,
    toOwnerVehicleImageView,
    toOwnerVehicleView,
    type OwnerVehicleDocumentView,
    type OwnerVehicleFeatureView,
    type OwnerVehicleImageView,
    type OwnerVehicleView,
} from './owner-vehicle.mapper';
import { OwnersVehiclesRepository } from './owners-vehicles.repository';
import {
    hasPrimaryImage,
    hasRequiredDocuments,
    requiredTypesFor,
} from './required-vehicle-documents';

const APPROVED_STATUSES = new Set<Vehicle['status']>(['active', 'inactive']);

/*
 * Owner fleet rules.
 * draft or rejected submits to pending_verification. Admin review is the only
 * path to active. The owner then toggles active and inactive.
 * Registration writes and new documents on an approved vehicle re-enter review
 * in the same transaction. Rate, location, images, and features do not.
 * commercialUse changes re-enter review because they select a different legal list.
 */
@Injectable()
export class OwnersVehiclesService {
    constructor(
        private readonly repository: OwnersVehiclesRepository,
        private readonly storage: FirebaseStorageService,
        private readonly database: DatabaseTransaction,
        private readonly config: ConfigService,
        private readonly bookings: BookingsRepository,
    ) {}

    /*
     * Creates a draft owned by the caller.
     * A normalized registration that already exists is a conflict, not a 500.
     */
    async create(
        ownerId: string,
        data: CreateOwnerVehicleRequestDto,
    ): Promise<OwnerVehicleView> {
        try {
            const { latitude, longitude, ...rest } = data;
            const vehicle = await this.repository.create({
                ownerId,
                ...rest,
                latitude: String(latitude),
                longitude: String(longitude),
            });
            return toOwnerVehicleView({
                vehicle,
                images: [],
                documents: [],
                features: [],
            });
        } catch (error) {
            this.rethrow(error);
        }
    }

    /*
     * Lists the caller's vehicles only, newest first, with masked documents.
     */
    async list(ownerId: string): Promise<OwnerVehicleView[]> {
        const vehicles = await this.repository.listByOwner(ownerId);
        return this.hydrate(vehicles);
    }

    /*
     * Returns one vehicle the caller owns. Another owner's id is not found.
     */
    async findOwned(
        ownerId: string,
        vehicleId: string,
    ): Promise<OwnerVehicleView> {
        const vehicle = await this.repository.findOwned(vehicleId, ownerId);
        if (!vehicle) throw new NotFoundError('Vehicle not found');
        const [view] = await this.hydrate([vehicle]);
        return view;
    }

    /*
     * Issues a signed upload scoped to this owner and vehicle.
     * The object is not stored as an image or document until a later call.
     */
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

    /*
     * Updates an editable vehicle. Pending review cannot be edited.
     * On an approved vehicle, a registration write or a commercialUse change
     * is written with the return to pending_verification in one transaction.
     * Rate and location changes stay on the current status.
     */
    async update(
        ownerId: string,
        vehicleId: string,
        data: UpdateOwnerVehicleRequestDto,
    ): Promise<OwnerVehicleView> {
        try {
            return await this.database.transaction(async (tx) => {
                const vehicle = await this.locked(ownerId, vehicleId, tx);
                this.assertEditable(vehicle.status);
                const patch = this.patchFrom(data);
                if (this.requiresReReview(vehicle, data)) {
                    Object.assign(patch, this.reReviewPatch());
                }
                const updated = await this.repository.updateOwned(
                    vehicleId,
                    ownerId,
                    patch,
                    tx,
                );
                if (!updated) throw new NotFoundError('Vehicle not found');
                return this.viewIn(updated, tx);
            });
        } catch (error) {
            this.rethrow(error);
        }
    }

    /*
     * Attaches an image. sort_order is assigned inside the vehicle lock so a
     * second image does not collide with the unique (vehicle, sort_order) index.
     * Images do not send an approved vehicle back to review.
     */
    async addImage(
        ownerId: string,
        vehicleId: string,
        storageKey: string,
        isPrimary = false,
    ): Promise<OwnerVehicleImageView> {
        await this.findOwned(ownerId, vehicleId);
        await this.storage.validateVehicleObject(
            ownerId,
            vehicleId,
            storageKey,
            'image',
        );
        try {
            const image = await this.database.transaction(async (tx) => {
                await this.locked(ownerId, vehicleId, tx);
                if (isPrimary)
                    await this.repository.clearPrimaryImages(vehicleId, tx);
                const sortOrder = await this.repository.nextImageSortOrder(
                    vehicleId,
                    tx,
                );
                return this.repository.insertImage(
                    { vehicleId, storageKey, isPrimary, sortOrder },
                    tx,
                );
            });
            return toOwnerVehicleImageView(image);
        } catch (error) {
            this.rethrow(error);
        }
    }

    /*
     * Removes an image that belongs to the caller. A missing image is not found.
     * Deleting an image does not change an approved vehicle's status.
     */
    async deleteImage(
        ownerId: string,
        vehicleId: string,
        imageId: string,
    ): Promise<void> {
        await this.database.transaction(async (tx) => {
            await this.locked(ownerId, vehicleId, tx);
            const image = await this.repository.deleteImage(
                vehicleId,
                imageId,
                tx,
            );
            if (!image) throw new NotFoundError('Vehicle image not found');
        });
    }

    /*
     * Makes one owned image primary and clears the previous primary in the
     * same transaction. The partial unique index allows only one primary.
     * Changing the primary image does not re-enter review.
     */
    async setPrimaryImage(
        ownerId: string,
        vehicleId: string,
        imageId: string,
    ): Promise<OwnerVehicleImageView> {
        try {
            const image = await this.database.transaction(async (tx) => {
                await this.locked(ownerId, vehicleId, tx);
                const existing = await this.repository.lockImage(
                    vehicleId,
                    imageId,
                    tx,
                );
                if (!existing)
                    throw new NotFoundError('Vehicle image not found');
                await this.repository.clearPrimaryImages(vehicleId, tx);
                const updated = await this.repository.markPrimary(imageId, tx);
                if (!updated)
                    throw new NotFoundError('Vehicle image not found');
                return updated;
            });
            return toOwnerVehicleImageView(image);
        } catch (error) {
            this.rethrow(error);
        }
    }

    /*
     * Replaces the feature set in one transaction.
     * Duplicate ids and inactive catalog rows are rejected before the write.
     * Features do not re-enter review.
     */
    async replaceFeatures(
        ownerId: string,
        vehicleId: string,
        features: OwnerVehicleFeatureRequestDto[],
    ): Promise<OwnerVehicleFeatureView[]> {
        const ids = features.map((feature) => feature.extraFeatureId);
        if (ids.length !== new Set(ids).size)
            throw new ValidationError('Features must be unique');
        const rows = await this.database.transaction(async (tx) => {
            await this.locked(ownerId, vehicleId, tx);
            const active = await this.repository.findMasterFeatures(ids, tx);
            if (
                active.length !== new Set(ids).size ||
                active.some((feature) => !feature.isActive)
            )
                throw new ValidationError('Feature is inactive or missing');
            await this.repository.deleteFeatures(vehicleId, tx);
            if (!features.length) return [];
            return this.repository.insertFeatures(
                features.map((feature) => ({ vehicleId, ...feature })),
                tx,
            );
        });
        return rows.map(toOwnerVehicleFeatureView);
    }

    /*
     * Stores one legal document. The number is encrypted with the vehicle id
     * before insert and only the masked form is returned.
     * An unexpired live row of the same type is a conflict. An expired live
     * row is superseded in the same transaction, then the new row is inserted.
     * On an approved vehicle the new document and the return to
     * pending_verification commit together.
     */
    async addDocument(
        ownerId: string,
        vehicleId: string,
        data: {
            documentType: VehicleDocument['documentType'];
            storageKey: string;
            documentNumber?: string;
            expiresAt?: string;
        },
    ): Promise<OwnerVehicleDocumentView> {
        await this.findOwned(ownerId, vehicleId);
        await this.storage.validateVehicleObject(
            ownerId,
            vehicleId,
            data.storageKey,
            'document',
        );
        const plaintext = data.documentNumber?.trim()
            ? data.documentNumber.trim()
            : null;
        const documentNumber = plaintext
            ? encryptDocumentNumber(plaintext, vehicleId, this.encryptionKey())
            : null;
        try {
            const document = await this.database.transaction(async (tx) => {
                const vehicle = await this.locked(ownerId, vehicleId, tx);
                const inserted = await this.repository.insertDocument(
                    {
                        vehicleId,
                        documentType: data.documentType,
                        storageKey: data.storageKey,
                        documentNumber,
                        expiresAt: data.expiresAt
                            ? new Date(data.expiresAt)
                            : null,
                    },
                    tx,
                );
                if (inserted.outcome === 'conflict')
                    throw new ConflictError(
                        'A live document of this type already exists',
                    );
                if (APPROVED_STATUSES.has(vehicle.status)) {
                    await this.repository.updateOwned(
                        vehicleId,
                        ownerId,
                        this.reReviewPatch(),
                        tx,
                    );
                }
                return inserted.document;
            });
            return this.toDocument(document);
        } catch (error) {
            this.rethrow(error);
        }
    }

    /*
     * Moves draft or rejected to pending_verification when the configured
     * legal list and a primary image are present. The list comes from
     * platform_settings for private or commercial use. This does not activate.
     */
    async submit(
        ownerId: string,
        vehicleId: string,
    ): Promise<OwnerVehicleView> {
        return this.database.transaction(async (tx) => {
            const vehicle = await this.locked(ownerId, vehicleId, tx);
            if (!['draft', 'rejected'].includes(vehicle.status))
                throw new ValidationError('Vehicle cannot be submitted');
            await this.assertLegalPacket(vehicle, tx);
            const updated = await this.repository.updateOwned(
                vehicleId,
                ownerId,
                this.reReviewPatch(),
                tx,
            );
            if (!updated) throw new NotFoundError('Vehicle not found');
            return this.viewIn(updated, tx);
        });
    }

    /*
     * Owner status toggle. Only active to inactive and inactive to active.
     * Returning to active re-checks the configured legal packet. Draft cannot
     * be activated here.
     */
    async setStatus(
        ownerId: string,
        vehicleId: string,
        status: 'active' | 'inactive',
    ): Promise<OwnerVehicleView> {
        return this.database.transaction(async (tx) => {
            const vehicle = await this.locked(ownerId, vehicleId, tx);
            const allowed =
                (vehicle.status === 'active' && status === 'inactive') ||
                (vehicle.status === 'inactive' && status === 'active');
            if (!allowed)
                throw new ValidationError(
                    'Vehicle status transition is invalid',
                );
            if (status === 'active') await this.assertLegalPacket(vehicle, tx);
            const updated = await this.repository.updateOwned(
                vehicleId,
                ownerId,
                { status },
                tx,
            );
            if (!updated) throw new NotFoundError('Vehicle not found');
            return this.viewIn(updated, tx);
        });
    }

    /*
     * Blocks pickup dates for a vehicle the caller owns.
     * The vehicle row is locked first, then holding bookings and blocks are
     * checked with the same half-open window booking create uses. The gist
     * exclusion on blocks is the backstop for two blocks.
     */
    async createBlock(
        ownerId: string,
        vehicleId: string,
        startsAt: string,
        endsAt: string,
        reason?: string,
    ) {
        const start = new Date(startsAt);
        const end = new Date(endsAt);
        if (
            Number.isNaN(start.getTime()) ||
            Number.isNaN(end.getTime()) ||
            end <= start
        )
            throw new ValidationError('Block end must be after start');
        try {
            return await this.database.transaction(async (tx) => {
                await this.locked(ownerId, vehicleId, tx);
                if (
                    await this.bookings.inventoryOverlap(
                        vehicleId,
                        start,
                        end,
                        tx,
                    )
                )
                    throw new ConflictError(
                        'Vehicle is unavailable for these dates',
                    );
                return this.repository.createBlock(
                    vehicleId,
                    ownerId,
                    start,
                    end,
                    reason,
                    tx,
                );
            });
        } catch (error) {
            if (error instanceof DomainException) throw error;
            if (postgresExclusionViolation(error))
                throw new ConflictError(
                    'Vehicle is unavailable for these dates',
                );
            throw error;
        }
    }

    /*
     * Lists availability blocks for a vehicle the caller owns.
     */
    async listBlocks(ownerId: string, vehicleId: string) {
        await this.findOwned(ownerId, vehicleId);
        return this.repository.listBlocks(vehicleId);
    }

    /*
     * Deletes one block on a vehicle the caller owns.
     * A block on another vehicle is not found.
     */
    async deleteBlock(ownerId: string, vehicleId: string, blockId: string) {
        await this.findOwned(ownerId, vehicleId);
        const block = await this.repository.deleteBlock(vehicleId, blockId);
        if (!block) throw new NotFoundError('Availability block not found');
    }

    /*
     * Approved vehicles lose that approval when identity or commercial class changes.
     * Rate, location, and descriptive fields are not identity.
     * A registration field that is present counts even when the text is unchanged,
     * because the approval covered the previous write, not this one.
     */
    private requiresReReview(
        vehicle: Vehicle,
        data: UpdateOwnerVehicleRequestDto,
    ): boolean {
        if (!APPROVED_STATUSES.has(vehicle.status)) return false;
        if (data.registrationNumber !== undefined) return true;
        return (
            data.commercialUse !== undefined &&
            data.commercialUse !== vehicle.commercialUse
        );
    }

    private reReviewPatch(): Partial<NewVehicle> {
        return {
            status: 'pending_verification',
            submittedAt: new Date(),
            reviewedAt: null,
            reviewedBy: null,
            rejectionReason: null,
        };
    }

    private assertEditable(status: Vehicle['status']): void {
        if (status === 'pending_verification')
            throw new ValidationError(
                'Vehicle cannot be edited while under review',
            );
    }

    /*
     * Primary image plus the configured legal list. Used by submit and by
     * reactivation. Admin approval uses the same predicates.
     */
    private async assertLegalPacket(
        vehicle: Vehicle,
        tx: DrizzleDbOrTx,
    ): Promise<void> {
        const artifacts = await this.repository.artifactsFor([vehicle.id], tx);
        const config = await this.repository.requiredDocumentTypes(tx);
        if (!hasPrimaryImage(artifacts.images))
            throw new ValidationError('A primary vehicle image is required');
        if (
            !hasRequiredDocuments(
                requiredTypesFor(vehicle.commercialUse, config),
                artifacts.documents,
            )
        )
            throw new ValidationError('Required vehicle documents are missing');
    }

    private async locked(
        ownerId: string,
        vehicleId: string,
        tx: DrizzleDbOrTx,
    ): Promise<Vehicle> {
        const vehicle = await this.repository.lockOwned(vehicleId, ownerId, tx);
        if (!vehicle) throw new NotFoundError('Vehicle not found');
        return vehicle;
    }

    private async hydrate(rows: Vehicle[]): Promise<OwnerVehicleView[]> {
        const artifacts = await this.repository.artifactsFor(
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

    private async viewIn(
        vehicle: Vehicle,
        tx: DrizzleDbOrTx,
    ): Promise<OwnerVehicleView> {
        const artifacts = await this.repository.artifactsFor([vehicle.id], tx);
        return this.toView(
            vehicle,
            artifacts.images,
            artifacts.documents,
            artifacts.features,
        );
    }

    private toView(
        vehicle: Vehicle,
        images: VehicleImage[],
        documents: VehicleDocument[],
        features: VehicleExtraFeature[],
    ): OwnerVehicleView {
        return toOwnerVehicleView({
            vehicle,
            images,
            documents: documents.map((document) => this.toDocument(document)),
            features,
        });
    }

    private toDocument(document: VehicleDocument): OwnerVehicleDocumentView {
        return toOwnerVehicleDocumentView(
            document,
            maskStoredDocumentNumber(
                document.documentNumber,
                document.vehicleId,
                this.encryptionKey(),
            ),
        );
    }

    private encryptionKey(): string {
        return this.config.getOrThrow<string>('DOCUMENT_ENCRYPTION_KEY');
    }

    private patchFrom(data: UpdateOwnerVehicleRequestDto): Partial<NewVehicle> {
        const patch: Partial<NewVehicle> = {};
        if (data.brand !== undefined) patch.brand = data.brand;
        if (data.model !== undefined) patch.model = data.model;
        if (data.registrationNumber !== undefined)
            patch.registrationNumber = data.registrationNumber;
        if (data.manufacturingYear !== undefined)
            patch.manufacturingYear = data.manufacturingYear;
        if (data.seatingCapacity !== undefined)
            patch.seatingCapacity = data.seatingCapacity;
        if (data.color !== undefined) patch.color = data.color;
        if (data.dailyRate !== undefined) patch.dailyRate = data.dailyRate;
        if (data.securityDeposit !== undefined)
            patch.securityDeposit = data.securityDeposit;
        if (data.latitude !== undefined) patch.latitude = String(data.latitude);
        if (data.longitude !== undefined)
            patch.longitude = String(data.longitude);
        if (data.commercialUse !== undefined)
            patch.commercialUse = data.commercialUse;
        if (data.vehicleType !== undefined)
            patch.vehicleType = data.vehicleType;
        if (data.transmission !== undefined)
            patch.transmission = data.transmission;
        if (data.fuelType !== undefined) patch.fuelType = data.fuelType;
        if (data.area !== undefined) patch.area = data.area;
        if (data.cityId !== undefined) patch.cityId = data.cityId;
        return patch;
    }

    /*
     * Unique indexes become ConflictError. Domain errors pass through.
     * An Error is rethrown unchanged. Any other value becomes
     * PersistenceInvariantException.
     */
    private rethrow(error: unknown): never {
        if (error instanceof DomainException) throw error;
        const constraint = postgresUniqueViolation(error);
        if (constraint?.includes('registration'))
            throw new ConflictError('Registration number already exists');
        if (
            constraint?.includes('sort_order') ||
            constraint?.includes('is_primary') ||
            constraint?.includes('vehicle_images')
        )
            throw new ConflictError(
                'Vehicle image conflicts with an existing image',
            );
        if (constraint?.includes('document'))
            throw new ConflictError(
                'A live document of this type already exists',
            );
        if (constraint?.includes('extra_feature'))
            throw new ConflictError('Vehicle feature already exists');
        if (constraint)
            throw new ConflictError(
                'Vehicle data conflicts with an existing record',
            );
        if (error instanceof Error) throw error;
        throw new PersistenceInvariantException();
    }
}
