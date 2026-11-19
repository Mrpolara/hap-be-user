import { Injectable } from '@nestjs/common';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import { UsersDocumentsService } from '@/modules/users/users-documents/users-documents.service';

import { AdminRepository } from './admin.repository';

/*
 * Admin document review. The decision and its audit row commit together.
 * The returned number is masked; ciphertext is not part of the response.
 */
@Injectable()
export class AdminService {
    constructor(
        private readonly admin: AdminRepository,
        private readonly documents: UsersDocumentsService,
        private readonly database: DatabaseTransaction,
    ) {}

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
}
