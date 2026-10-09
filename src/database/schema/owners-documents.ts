// src/database/schema/owner-documents.ts

import { index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

import { documentStatusEnum, documentTypeEnum } from './enums';

import { owners } from './owners';

export const ownerDocuments = pgTable(
    'owner_documents',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        ownerId: uuid('owner_id')
            .notNull()
            .references(() => owners.id, {
                onDelete: 'cascade',
            }),

        documentType: documentTypeEnum('document_type').notNull(),

        documentNumber: varchar('document_number', {
            length: 100,
        }),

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
            .notNull(),
    },
    (table) => [index('owner_documents_owner_id_idx').on(table.ownerId)],
);
