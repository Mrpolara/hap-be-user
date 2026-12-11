import { Injectable } from '@nestjs/common';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { DocumentStatus, UserDocument } from '@/database/types';
import { FirebaseStorageService } from '@/integrations/firebase/firebase-storage.service';
import { UsersDocumentsService } from '@/modules/users/users-documents/users-documents.service';

import {
    ADMIN_DOCUMENT_SORT_FIELDS,
    type ListAdminDocumentsQueryDto,
} from '../dto/list-admin-documents.query.dto';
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
     * KYC queue with search, whitelist sort, filters, and page totals.
     * Omitting status returns pending and under_review. Numbers are masked.
     * Each row includes a signed read URL for that user.
     */
    async listDocuments(
        query: ListAdminDocumentsQueryDto,
    ): Promise<AdminListPage<AdminDocumentView>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_DOCUMENT_SORT_FIELDS,
            'createdAt',
        );
        const statuses: DocumentStatus[] = query.status
            ? [query.status]
            : ['pending', 'under_review'];
        const { rows, total } = await this.admin.listDocuments({
            statuses,
            documentType: query.documentType,
            userId: query.userId,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        const items = await Promise.all(rows.map((document) => this.toView(document)));
        return adminListPage(items, total, list.page, list.limit);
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

    /*
     * Document review timeline from audit_logs plus the current document view.
     * History is empty when no audit rows exist yet (no invented events).
     */
    async getDocumentHistory(documentId: string): Promise<{
        document: AdminDocumentView;
        timeline: {
            id: string;
            actorId: string | null;
            action: string;
            createdAt: Date;
            metadata: unknown;
        }[];
    }> {
        const document = await this.admin.findDocumentById(documentId);
        if (!document) throw new NotFoundError('User document not found');
        const timeline = await this.admin.listDocumentAuditTimeline(documentId);
        return {
            document: await this.toView(document),
            timeline,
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
