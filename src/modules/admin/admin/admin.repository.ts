import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    ilike,
    inArray,
    or,
    type SQL,
} from 'drizzle-orm';

import type { AdminSortOrder } from '@/common/http/admin-list-query.dto';
import { escapeIlike, isUuid } from '@/common/http/admin-list-search';
import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { auditLogs, userDocuments, users } from '@/database/schema';
import type {
    DocumentStatus,
    DocumentType,
    UserDocument,
} from '@/database/types';

import type { AdminDocumentSortBy } from '../dto/list-admin-documents.query.dto';

export type AdminDocumentListFilter = {
    statuses: DocumentStatus[];
    documentType?: DocumentType;
    userId?: string;
    q?: string;
    sortBy: AdminDocumentSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

/*
 * Persistence for admin document decisions.
 * The service opens the transaction and passes it in.
 */
@Injectable()
export class AdminRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Review queue with search, whitelist sort, filters, and offset pagination.
     * Join to users is only for q (phone / name). Document numbers stay out of
     * the search predicate because they are ciphertext.
     */
    async listDocuments(
        filter: AdminDocumentListFilter,
    ): Promise<{ rows: UserDocument[]; total: number }> {
        const where = this.listWhere(filter);
        const order = this.orderBy(filter.sortBy, filter.sortOrder);
        const [totalRow] = await this.db
            .select({ total: count() })
            .from(userDocuments)
            .leftJoin(users, eq(userDocuments.userId, users.id))
            .where(where);
        const rows = await this.db
            .select({ document: userDocuments })
            .from(userDocuments)
            .leftJoin(users, eq(userDocuments.userId, users.id))
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows: rows.map((row) => row.document),
            total: Number(totalRow?.total ?? 0),
        };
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

    /*
     * Loads one user document by id for the verification history screen.
     */
    async findDocumentById(
        documentId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserDocument | undefined> {
        const [row] = await db
            .select()
            .from(userDocuments)
            .where(eq(userDocuments.id, documentId))
            .limit(1);
        return row;
    }

    /*
     * Append-only audit rows for one user_document, oldest first.
     * Document status history is reconstructed from these writes.
     */
    async listDocumentAuditTimeline(
        documentId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<
        {
            id: string;
            actorId: string | null;
            action: string;
            createdAt: Date;
            metadata: unknown;
        }[]
    > {
        return db
            .select({
                id: auditLogs.id,
                actorId: auditLogs.actorId,
                action: auditLogs.action,
                createdAt: auditLogs.createdAt,
                metadata: auditLogs.metadata,
            })
            .from(auditLogs)
            .where(
                and(
                    eq(auditLogs.entityType, 'user_document'),
                    eq(auditLogs.entityId, documentId),
                ),
            )
            .orderBy(asc(auditLogs.createdAt), asc(auditLogs.id));
    }

    private listWhere(filter: AdminDocumentListFilter): SQL | undefined {
        const parts: SQL[] = [
            inArray(userDocuments.status, filter.statuses),
        ];
        if (filter.documentType) {
            parts.push(eq(userDocuments.documentType, filter.documentType));
        }
        if (filter.userId) {
            parts.push(eq(userDocuments.userId, filter.userId));
        }
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [
                ilike(users.phoneE164, pattern),
                ilike(users.firstName, pattern),
                ilike(users.lastName, pattern),
            ];
            if (isUuid(filter.q)) {
                searchParts.unshift(eq(userDocuments.userId, filter.q));
            }
            parts.push(or(...searchParts)!);
        }
        return and(...parts);
    }

    private orderBy(sortBy: AdminDocumentSortBy, sortOrder: AdminSortOrder) {
        const column = {
            createdAt: userDocuments.createdAt,
            updatedAt: userDocuments.updatedAt,
            reviewedAt: userDocuments.reviewedAt,
            status: userDocuments.status,
            documentType: userDocuments.documentType,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(userDocuments.id)] as const;
    }
}
