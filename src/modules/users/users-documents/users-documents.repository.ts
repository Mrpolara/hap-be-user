// src/modules/users/documents/users-documents.repository.ts

import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { userDocuments, users } from '@/database/schema';
import type { UserDocument, NewUserDocument } from '@/database/types';

/**
 * Provides database operations for user documents.
 *
 * This repository is responsible only for persistence and does not
 * contain user-facing business logic.
 */
@Injectable()
export class UsersDocumentsRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    /**
     * Retrieves all documents belonging to a user.
     *
     * Results are ordered from newest to oldest based on creation time.
     *
     * @param userId User profile ID.
     * @param db Database connection or transaction to use.
     * @returns All documents belonging to the user.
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

    /**
     * Creates a new user document.
     *
     * @param data User document data including the user ID.
     * @param db Database connection or transaction to use.
     * @returns The newly created user document.
     */
    async create(
        data: NewUserDocument,
        db: DrizzleDbOrTx = this.db,
    ): Promise<UserDocument> {
        return db.transaction(async (tx) => {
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
            if (existing)
                throw new ConflictException(
                    'A live document of this type already exists',
                );
            const [document] = await tx
                .insert(userDocuments)
                .values(data)
                .returning();
            return document;
        });
    }
}
