import { Injectable } from '@nestjs/common';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { DocumentStatus, UserDocument } from '@/database/types';
import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';
import { UsersDocumentsService } from '@/modules/users/users-documents/users-documents.service';

import { AdminRepository } from './admin.repository';

export type AdminDocumentView = {
    id: string;
    userId: string;
    documentType: UserDocument['documentType'];
    documentNumber: string | null;
    downloadUrl: string;
    status: UserDocument['status'];
    rejectionReason: string | null;
    expiresAt: Date | null;
    verifiedAt: Date | null;
    reviewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
};

/*
 * Admin document review. The decision and its audit row commit together.
 * The returned number is masked; ciphertext is not part of the response.
 */
@Injectable()
export class AdminService {
    constructor(
        private readonly admin: AdminRepository,
        private readonly documents: UsersDocumentsService,
        private readonly storage: FirebaseStorageService,
        private readonly database: DatabaseTransaction,
    ) {}

    /*
     * KYC queue. Omitting status returns pending and under_review.
     * Numbers are masked. Each row includes a signed read URL for that user.
     */
    async listDocuments(status?: DocumentStatus): Promise<AdminDocumentView[]> {
        const statuses: DocumentStatus[] = status
            ? [status]
            : ['pending', 'under_review'];
        const rows = await this.admin.listDocuments(statuses);
        return Promise.all(rows.map((document) => this.toView(document)));
    }

    /*
     * Verifies or rejects a document that is still pending or under review.
     * Rejection requires a reason. A document outside that status is not found.
     */
    async reviewDocument(
        actorId: string,
        documentId: string,
        status: 'verified' | 'rejected',
        reason: string | null,
    ) {
        if (status === 'rejected' && !reason)
            throw new ValidationError('Rejection reason is required');
        const document = await this.database.transaction((tx) =>
            this.admin.reviewDocument(actorId, documentId, status, reason, tx),
        );
        if (!document) throw new NotFoundError('User document not found');
        return {
            ...document,
            documentNumber: this.documents.maskStoredNumber(
                document.documentNumber,
                document.userId,
            ),
        };
    }

    private async toView(document: UserDocument): Promise<AdminDocumentView> {
        return {
            id: document.id,
            userId: document.userId,
            documentType: document.documentType,
            documentNumber: this.documents.maskStoredNumber(
                document.documentNumber,
                document.userId,
            ),
            downloadUrl: await this.storage.signedRead(
                document.userId,
                document.storageKey,
                'document',
            ),
            status: document.status,
            rejectionReason: document.rejectionReason,
            expiresAt: document.expiresAt,
            verifiedAt: document.verifiedAt,
            reviewedAt: document.reviewedAt,
            createdAt: document.createdAt,
            updatedAt: document.updatedAt,
        };
    }
}
