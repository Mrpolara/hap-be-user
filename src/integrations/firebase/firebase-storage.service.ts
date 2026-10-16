import { randomUUID } from 'node:crypto';
import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Storage } from 'firebase-admin/storage';
import { FIREBASE_STORAGE } from './firebase.constants';

type StorageBucket = ReturnType<Storage['bucket']>;
export type UserUploadPurpose = 'document' | 'profile';
export type VehicleUploadPurpose = 'image' | 'document';
type UploadPurpose = UserUploadPurpose | VehicleUploadPurpose;
const SIGNED_URL_LIFETIME_MS = 300_000;
const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Issues private, immutable uploads and checks caller ownership before storage access. */
@Injectable()
export class FirebaseStorageService {
    constructor(
        @Inject(FIREBASE_STORAGE) private readonly bucket: StorageBucket,
        private readonly config: ConfigService,
    ) {}

    async issueUpload(
        userId: string,
        purpose: UserUploadPurpose,
        contentType: string,
    ) {
        this.assertContentType(purpose, contentType);
        const storageKey = `${this.prefix(userId, purpose)}${randomUUID()}`;
        const expires = Date.now() + SIGNED_URL_LIFETIME_MS;
        const headers = {
            'Content-Type': contentType,
            'x-goog-if-generation-match': '0',
            'x-goog-content-length-range': `1,${this.maxBytes(purpose)}`,
        };
        try {
            const [uploadUrl] = await this.bucket
                .file(storageKey)
                .getSignedUrl({
                    version: 'v4',
                    action: 'write',
                    expires,
                    contentType,
                    extensionHeaders: {
                        'x-goog-if-generation-match': '0',
                        'x-goog-content-length-range': `1,${this.maxBytes(purpose)}`,
                    },
                });
            return {
                storageKey,
                uploadUrl,
                method: 'PUT' as const,
                headers,
                expiresAt: new Date(expires).toISOString(),
                maxBytes: this.maxBytes(purpose),
            };
        } catch {
            throw new ServiceUnavailableException('Storage is unavailable');
        }
    }

    async issueVehicleUpload(
        ownerId: string,
        vehicleId: string,
        purpose: VehicleUploadPurpose,
        contentType: string,
    ) {
        this.assertContentType(purpose, contentType);
        const storageKey = `${this.vehiclePrefix(ownerId, vehicleId, purpose)}${randomUUID()}`;
        return this.issue(storageKey, purpose, contentType);
    }

    async validateObject(
        userId: string,
        key: string,
        purpose: UserUploadPurpose,
    ): Promise<string> {
        this.assertOwnedKey(userId, key, purpose);
        try {
            const file = this.bucket.file(key);
            const [metadata] = await file.getMetadata();
            const size = Number(metadata.size);
            const contentType = metadata.contentType ?? '';
            this.assertContentType(purpose, contentType);
            if (
                !Number.isSafeInteger(size) ||
                size < 1 ||
                size > this.maxBytes(purpose)
            )
                throw new BadRequestException('Uploaded file size is invalid');
            // Pin the byte check to the generation whose metadata was inspected.
            const [bytes] = await this.bucket
                .file(key, { generation: metadata.generation })
                .download({ start: 0, end: 11 });
            if (!this.matchesSignature(bytes, contentType))
                throw new BadRequestException(
                    'Uploaded file content does not match its type',
                );
            return key;
        } catch (error: unknown) {
            if (error instanceof BadRequestException) throw error;
            if (this.isMissing(error))
                throw new NotFoundException('Uploaded file not found');
            throw new ServiceUnavailableException('Storage is unavailable');
        }
    }

    async validateVehicleObject(
        ownerId: string,
        vehicleId: string,
        key: string,
        purpose: VehicleUploadPurpose,
    ): Promise<string> {
        this.assertVehicleKey(ownerId, vehicleId, key, purpose);
        return this.validate(key, purpose);
    }

    async signedRead(
        userId: string,
        key: string,
        purpose: UserUploadPurpose,
    ): Promise<string> {
        this.assertOwnedKey(userId, key, purpose);
        try {
            const [url] = await this.bucket.file(key).getSignedUrl({
                version: 'v4',
                action: 'read',
                expires: Date.now() + SIGNED_URL_LIFETIME_MS,
                responseDisposition: 'attachment',
            });
            return url;
        } catch {
            throw new ServiceUnavailableException('Storage is unavailable');
        }
    }

    async signedVehicleRead(
        ownerId: string,
        vehicleId: string,
        key: string,
    ): Promise<string> {
        this.assertVehicleKey(ownerId, vehicleId, key, 'image');
        try {
            const [url] = await this.bucket.file(key).getSignedUrl({
                version: 'v4',
                action: 'read',
                expires: Date.now() + SIGNED_URL_LIFETIME_MS,
                responseDisposition: 'inline',
            });
            return url;
        } catch {
            throw new ServiceUnavailableException('Storage is unavailable');
        }
    }

    private async issue(
        storageKey: string,
        purpose: UploadPurpose,
        contentType: string,
    ) {
        const expires = Date.now() + SIGNED_URL_LIFETIME_MS;
        const headers = {
            'Content-Type': contentType,
            'x-goog-if-generation-match': '0',
            'x-goog-content-length-range': `1,${this.maxBytes(purpose)}`,
        };
        try {
            const [uploadUrl] = await this.bucket
                .file(storageKey)
                .getSignedUrl({
                    version: 'v4',
                    action: 'write',
                    expires,
                    contentType,
                    extensionHeaders: {
                        'x-goog-if-generation-match': '0',
                        'x-goog-content-length-range': `1,${this.maxBytes(purpose)}`,
                    },
                });
            return {
                storageKey,
                uploadUrl,
                method: 'PUT' as const,
                headers,
                expiresAt: new Date(expires).toISOString(),
                maxBytes: this.maxBytes(purpose),
            };
        } catch {
            throw new ServiceUnavailableException('Storage is unavailable');
        }
    }

    private async validate(
        key: string,
        purpose: UploadPurpose,
    ): Promise<string> {
        try {
            const file = this.bucket.file(key);
            const [metadata] = await file.getMetadata();
            const size = Number(metadata.size);
            const contentType = metadata.contentType ?? '';
            this.assertContentType(purpose, contentType);
            if (
                !Number.isSafeInteger(size) ||
                size < 1 ||
                size > this.maxBytes(purpose)
            )
                throw new BadRequestException('Uploaded file size is invalid');
            const [bytes] = await this.bucket
                .file(key, { generation: metadata.generation })
                .download({ start: 0, end: 11 });
            if (!this.matchesSignature(bytes, contentType))
                throw new BadRequestException(
                    'Uploaded file content does not match its type',
                );
            return key;
        } catch (error: unknown) {
            if (error instanceof BadRequestException) throw error;
            if (this.isMissing(error))
                throw new NotFoundException('Uploaded file not found');
            throw new ServiceUnavailableException('Storage is unavailable');
        }
    }

    private prefix(userId: string, purpose: UserUploadPurpose): string {
        if (!['document', 'profile'].includes(purpose))
            throw new BadRequestException('Upload purpose is invalid');
        const environment = this.config.getOrThrow<string>('NODE_ENV');
        const root = environment === 'production' ? '' : 'uat/';
        return `${root}users/${userId}/${purpose === 'document' ? 'documents' : 'profile'}/`;
    }

    private vehiclePrefix(
        ownerId: string,
        vehicleId: string,
        purpose: VehicleUploadPurpose,
    ): string {
        const environment = this.config.getOrThrow<string>('NODE_ENV');
        const root = environment === 'production' ? '' : 'uat/';
        return `${root}owners/${ownerId}/vehicles/${vehicleId}/${purpose === 'image' ? 'images' : 'documents'}/`;
    }

    private assertOwnedKey(
        userId: string,
        key: string,
        purpose: UserUploadPurpose,
    ): void {
        const prefix = this.prefix(userId, purpose);
        if (
            !key.startsWith(prefix) ||
            !UUID_PATTERN.test(key.slice(prefix.length))
        )
            throw new NotFoundException('Uploaded file not found');
    }

    private assertVehicleKey(
        ownerId: string,
        vehicleId: string,
        key: string,
        purpose: VehicleUploadPurpose,
    ): void {
        const prefix = this.vehiclePrefix(ownerId, vehicleId, purpose);
        if (
            !key.startsWith(prefix) ||
            !UUID_PATTERN.test(key.slice(prefix.length))
        )
            throw new NotFoundException('Uploaded file not found');
    }

    private maxBytes(purpose: UploadPurpose): number {
        return (purpose === 'document' ? 10 : 5) * 1024 * 1024;
    }

    private assertContentType(
        purpose: UploadPurpose,
        contentType: string,
    ): void {
        const allowed =
            purpose === 'document'
                ? ['image/jpeg', 'image/png', 'application/pdf']
                : ['image/jpeg', 'image/png'];
        if (!allowed.includes(contentType))
            throw new BadRequestException('File content type is not allowed');
    }

    private matchesSignature(bytes: Buffer, contentType: string): boolean {
        if (contentType === 'image/jpeg')
            return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
        if (contentType === 'image/png')
            return bytes
                .subarray(0, 8)
                .equals(
                    Buffer.from([
                        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
                    ]),
                );
        return bytes.subarray(0, 5).equals(Buffer.from('%PDF-'));
    }

    private isMissing(error: unknown): boolean {
        return (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 404
        );
    }
}
