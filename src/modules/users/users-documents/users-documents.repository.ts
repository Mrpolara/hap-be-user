import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { userDocuments, users } from '@/database/schema';
import type { UserDocument, NewUserDocument } from '@/database/types';

export type CreateUserDocumentResult =
    { outcome: 'created'; document: UserDocument } | { outcome: 'conflict' };

/*
 * Persistence for user documents.
 * SQL invariants live here. The service opens the transaction for inserts.
 */
@Injectable()
export class UsersDocumentsRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /*
     * Read ordered newest first. Does not update verified_at or updated_at.
     */
    async findByUserId(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserDocument[]> {
        return db
            .select()
            .from(userDocuments)
            .where(eq(userDocuments.userId, userId))
            .orderBy(desc(userDocuments.createdAt));
    }

    async findSummaryByUserId(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<
        Array<{
            documentType: UserDocument['documentType'];
            status: UserDocument['status'];
        }>
    > {
        return db
            .select({
                documentType: userDocuments.documentType,
                status: userDocuments.status,
            })
            .from(userDocuments)
            .where(eq(userDocuments.userId, userId))
            .orderBy(
                asc(userDocuments.documentType),
                desc(userDocuments.createdAt),
            );
    }

    /*
     * Locks the user, supersedes expired live rows, and inserts.
     * A remaining live row is returned as outcome conflict. The service
     * turns that into ConflictError. The caller passes the transaction.
     */
    async create(
        data: NewUserDocument,
        tx: DrizzleDbOrTx,
    ): Promise<CreateUserDocumentResult> {
        await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, data.userId))
            .for('update');
        const live = and(
            eq(userDocuments.userId, data.userId),
            eq(userDocuments.documentType, data.documentType),
            inArray(userDocuments.status, [
                'pending',
                'under_review',
                'verified',
            ]),
        );
        await tx
            .update(userDocuments)
            .set({ status: 'superseded' })
            .where(and(live, lte(userDocuments.expiresAt, sql`now()`)));
        const [existing] = await tx
            .select({ id: userDocuments.id })
            .from(userDocuments)
            .where(live);
        if (existing) return { outcome: 'conflict' };
        const [document] = await tx
            .insert(userDocuments)
            .values(data)
            .returning();
        return { outcome: 'created', document };
    }
}
