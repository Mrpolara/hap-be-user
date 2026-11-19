/*
 * Legal files for one vehicle.
 * document_number is AES-GCM ciphertext (or legacy plaintext written before
 * encryption) and is wider than the owner-supplied identifier so the v1
 * token fits. API responses mask it. The partial unique index allows a new
 * row only after the previous live row is rejected, superseded, or no longer
 * live. Expired live rows are superseded by the service before insert.
 */
import { sql } from 'drizzle-orm';
import {
    index,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { documentStatusEnum, vehicleDocumentTypeEnum } from './enums';

import { vehicles } from './vehicles';

export const vehicleDocuments = pgTable(
    'vehicle_documents',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        vehicleId: uuid('vehicle_id')
            .notNull()
            .references(() => vehicles.id, {
                onDelete: 'cascade',
            }),

        documentType: vehicleDocumentTypeEnum('document_type').notNull(),

        documentNumber: text('document_number'),

        storageKey: varchar('storage_key', {
            length: 500,
        }).notNull(),

        status: documentStatusEnum('status').default('pending').notNull(),

        rejectionReason: varchar('rejection_reason', {
            length: 500,
        }),

        verifiedAt: timestamp('verified_at', {
            withTimezone: true,
        }),

        reviewedAt: timestamp('reviewed_at', {
            withTimezone: true,
        }),

        expiresAt: timestamp('expires_at', {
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
        index('vehicle_documents_vehicle_id_idx').on(table.vehicleId),
        uniqueIndex('vehicle_documents_vehicle_id_document_type_live_idx')
            .on(table.vehicleId, table.documentType)
            .where(
                sql`${table.status} IN ('pending', 'under_review', 'verified')`,
            ),
    ],
);
