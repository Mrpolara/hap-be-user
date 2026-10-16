import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';
import type { UserDocumentDto } from './dto/users-document.dto';
// src/modules/users/users-documents/users-documents.service.ts

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Injectable } from '@nestjs/common';

import { UsersDocumentsRepository } from './users-documents.repository';

import type { UserDocument, NewUserDocument } from '@/database/types';

/**
 * Provides business logic for managing user documents.
 *
 * Resolves the authenticated user to a user profile before
 * performing document operations.
 */
@Injectable()
export class UsersDocumentsService {
    constructor(
        private readonly usersDocumentsRepository: UsersDocumentsRepository,
        private readonly config: ConfigService,
        private readonly storage: FirebaseStorageService,
    ) {}

    /**
     * Retrieves all documents belonging to the authenticated user.
     *
     * @param userId Authenticated user ID.
     * @returns All documents associated with the user.
     * @throws NotFoundException When the user profile does not exist.
     */
    async findByUserId(userId: string): Promise<UserDocumentDto[]> {
        const documents =
            await this.usersDocumentsRepository.findByUserId(userId);
        return Promise.all(
            documents.map((document) => this.toResponse(document)),
        );
    }

    findSummaryByUserId(userId: string) {
        return this.usersDocumentsRepository.findSummaryByUserId(userId);
    }

    /**
     * Creates a new document for the authenticated user.
     *
     * The user ID is resolved internally from the authenticated user.
     *
     * @param userId Authenticated user ID.
     * @param data Document data without the user ID.
     * @returns The newly created user document.
     * @throws NotFoundException When the user profile does not exist.
     */
    async create(
        userId: string,
        data: Omit<NewUserDocument, 'userId'>,
    ): Promise<UserDocumentDto> {
        await this.storage.validateObject(userId, data.storageKey, 'document');
        // Sign before persistence so a storage outage cannot make a retry 409.
        const downloadUrl = await this.storage.signedRead(
            userId,
            data.storageKey,
            'document',
        );
        const document = await this.usersDocumentsRepository.create({
            ...data,
            documentNumber: data.documentNumber
                ? this.encryptNumber(data.documentNumber, userId)
                : null,
            userId,
        });
        return this.toResponse(document, downloadUrl);
    }
    private async toResponse(
        document: UserDocument,
        signedUrl?: string,
    ): Promise<UserDocumentDto> {
        return {
            id: document.id,
            documentType: document.documentType,
            documentNumber: this.decryptNumber(
                document.documentNumber,
                document.userId,
            ),
            downloadUrl:
                signedUrl ??
                (await this.storage.signedRead(
                    document.userId,
                    document.storageKey,
                    'document',
                )),
            status: document.status,
            rejectionReason: document.rejectionReason,
            expiresAt: document.expiresAt,
            verifiedAt: document.verifiedAt,
            reviewedAt: document.reviewedAt,
            createdAt: document.createdAt,
            updatedAt: document.updatedAt,
        };
    }

    private encryptNumber(value: string, userId: string): string {
        const iv = randomBytes(12);
        const key = Buffer.from(
            this.config.getOrThrow<string>('DOCUMENT_ENCRYPTION_KEY'),
            'hex',
        );
        const cipher = createCipheriv('aes-256-gcm', key, iv);
        cipher.setAAD(Buffer.from(userId));
        const ciphertext = Buffer.concat([
            cipher.update(value, 'utf8'),
            cipher.final(),
        ]);
        return [
            'v1',
            iv.toString('hex'),
            cipher.getAuthTag().toString('hex'),
            ciphertext.toString('base64'),
        ].join(':');
    }

    private decryptNumber(value: string | null, userId: string): string | null {
        if (value === null) return null;
        const [version, iv, tag, ciphertext] = value.split(':');
        if (version !== 'v1' || !iv || !tag || !ciphertext)
            throw new Error('Invalid encrypted document');
        const key = Buffer.from(
            this.config.getOrThrow<string>('DOCUMENT_ENCRYPTION_KEY'),
            'hex',
        );
        const decipher = createDecipheriv(
            'aes-256-gcm',
            key,
            Buffer.from(iv, 'hex'),
        );
        decipher.setAAD(Buffer.from(userId));
        decipher.setAuthTag(Buffer.from(tag, 'hex'));
        return Buffer.concat([
            decipher.update(Buffer.from(ciphertext, 'base64')),
            decipher.final(),
        ]).toString('utf8');
    }
}
