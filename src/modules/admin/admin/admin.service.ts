import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import { auditLogs, userDocuments } from '@/database/schema';

@Injectable()
export class AdminService {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async reviewDocument(
        actorId: string,
        documentId: string,
        status: 'verified' | 'rejected',
        reason: string | null,
    ) {
        if (status === 'rejected' && !reason)
            throw new BadRequestException('Rejection reason is required');
        return this.db.transaction(async (tx) => {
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
                        inArray(userDocuments.status, [
                            'pending',
                            'under_review',
                        ]),
                    ),
                )
                .returning();
            if (!document)
                throw new NotFoundException('User document not found');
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
        });
    }
}
