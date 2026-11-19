import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';
import type { UserDocumentDto } from './dto/users-document.dto';

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Injectable } from '@nestjs/common';

import {
    ConflictError,
    DocumentIntegrityException,
} from '@/common/exceptions/domain.exception';
import { maskDocumentNumber } from '@/common/security/mask-document-number';
import { DatabaseTransaction } from '@/database/database-transaction.service';

import { UsersDocumentsRepository } from './users-documents.repository';

import type { UserDocument, NewUserDocument } from '@/database/types';

/*
 * User document rules.
 * Numbers are encrypted before insert and masked on the way out.
 * Ciphertext that fails authentication becomes DocumentIntegrityException.
 */
@Injectable()
export class UsersDocumentsService {
    constructor(
        private readonly usersDocumentsRepository: UsersDocumentsRepository,
        private readonly config: ConfigService,
        private readonly storage: FirebaseStorageService,
        private readonly database: DatabaseTransaction,
    ) {}

    /*
     * Lists the caller's documents. This read does not write verified_at,
     * updated_at, or any other retention anchor.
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

    /*
     * Stores one document for the authenticated user.
     * The signed read URL is created before the insert so a storage failure
     * does not leave a row that the next attempt would reject as a conflict.
     */
    async create(
        userId: string,
        data: Omit<NewUserDocument, 'userId'>,
    ): Promise<UserDocumentDto> {
        await this.storage.validateObject(userId, data.storageKey, 'document');
        const downloadUrl = await this.storage.signedRead(
            userId,
            data.storageKey,
            'document',
        );
        /*
         * The user-row lock, expired-document supersede, and insert share one
         * transaction. A remaining live document is a service conflict, and
         * throwing here rolls the supersede back with the insert.
         */
        const document = await this.database.transaction(async (tx) => {
            const result = await this.usersDocumentsRepository.create(
                {
                    ...data,
                    documentNumber: data.documentNumber
                        ? this.encryptNumber(data.documentNumber, userId)
                        : null,
                    userId,
                },
                tx,
            );
            if (result.outcome === 'conflict') {
                throw new ConflictError(
                    'A live document of this type already exists',
                );
            }
            return result.document;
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
            documentNumber: maskDocumentNumber(
                this.decryptNumber(document.documentNumber, document.userId),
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
            throw new DocumentIntegrityException();
        const key = Buffer.from(
            this.config.getOrThrow<string>('DOCUMENT_ENCRYPTION_KEY'),
            'hex',
        );
        try {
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
        } catch (error) {
            if (error instanceof DocumentIntegrityException) throw error;
            throw new DocumentIntegrityException();
        }
    }

    /*
     * Decrypts a stored number and returns only its masked form.
     */
    maskStoredNumber(value: string | null, userId: string): string | null {
        return maskDocumentNumber(this.decryptNumber(value, userId));
    }
}
