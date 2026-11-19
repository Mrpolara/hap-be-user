import { Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';

import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import { auditLogs, userDocuments } from '@/database/schema';

/*
 * Persistence for admin document decisions.
 * The service opens the transaction and passes it in.
 */
@Injectable()
export class AdminRepository {
    /*
     * Updates one reviewable document and writes the matching audit row.
     * The caller supplies the service transaction. Zero rows means the document
     * was not pending or under review.
     */
    async reviewDocument(
        actorId: string,
        documentId: string,
        status: 'verified' | 'rejected',
        reason: string | null,
        tx: DrizzleDbOrTx,
    ) {
        const [document] = await tx
            .update(userDocuments)
            .set({
                status,
                reviewedAt: new Date(),
                reviewedBy: actorId,
                verifiedAt: status === 'verified' ? new Date() : null,
                rejectionReason: reason,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(userDocuments.id, documentId),
                    inArray(userDocuments.status, ['pending', 'under_review']),
                ),
            )
            .returning();
        if (!document) return undefined;
        await tx.insert(auditLogs).values({
            actorId,
            action:
                status === 'verified'
                    ? 'user_document.verified'
                    : 'user_document.rejected',
            entityType: 'user_document',
            entityId: documentId,
            metadata: reason ? { reason } : null,
        });
        return document;
    }
}
