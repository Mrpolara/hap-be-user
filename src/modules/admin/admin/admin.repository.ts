import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { auditLogs, userDocuments } from '@/database/schema';
import type { DocumentStatus, UserDocument } from '@/database/types';

/*
 * Persistence for admin document decisions.
 * The service opens the transaction and passes it in.
 */
@Injectable()
export class AdminRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Review queue. The caller chooses the statuses. Newest submissions first.
     * This read does not write verified_at or any other retention anchor.
     */
    async listDocuments(statuses: DocumentStatus[]): Promise<UserDocument[]> {
        return this.db
            .select()
            .from(userDocuments)
            .where(inArray(userDocuments.status, statuses))
            .orderBy(desc(userDocuments.createdAt));
    }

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
