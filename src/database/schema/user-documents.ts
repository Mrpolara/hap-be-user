/*
 * One live document per user and type. The partial unique index
 * user_documents_user_id_document_type_idx covers pending, under_review, and
 * verified. Expired live rows are superseded before insert. A remaining live
 * row is a conflict the document service rejects. Reads do not change
 * verified_at, which is a KYC retention anchor.
 */
import { sql } from 'drizzle-orm';
import {
    text,
    index,
    pgTable,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { documentStatusEnum, documentTypeEnum } from './enums';

import { users } from './users';

export const userDocuments = pgTable(
    'user_documents',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, {
                onDelete: 'restrict',
            }),

        documentType: documentTypeEnum('document_type').notNull(),

        documentNumber: text('document_number'),

        storageKey: varchar('storage_key', {
            length: 500,
        }).notNull(),

        status: documentStatusEnum('status').default('pending').notNull(),

        rejectionReason: varchar('rejection_reason', {
            length: 500,
        }),

        expiresAt: timestamp('expires_at', {
            withTimezone: true,
        }),

        verifiedAt: timestamp('verified_at', {
            withTimezone: true,
        }),

        reviewedBy: uuid('reviewed_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        reviewedAt: timestamp('reviewed_at', {
            withTimezone: true,
        }),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),

        updatedAt: timestamp('updated_at', {
            withTimezone: true,
        })
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        index('user_documents_user_id_idx').on(table.userId),
        uniqueIndex('user_documents_user_id_document_type_idx')
            .on(table.userId, table.documentType)
            .where(
                sql`${table.status} IN ('pending', 'under_review', 'verified')`,
            ),
    ],
);
