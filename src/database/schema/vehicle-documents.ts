// src/database/schema/vehicle-documents.ts

import { index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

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
    (table) => [index('vehicle_documents_vehicle_id_idx').on(table.vehicleId)],
);
