// src/database/types/owner-documents.ts

import { ownerDocuments } from '@/database/schema';

export type OwnerDocument = typeof ownerDocuments.$inferSelect;

export type NewOwnerDocument = typeof ownerDocuments.$inferInsert;

export type UpdateOwnerDocument = Partial<
    Omit<NewOwnerDocument, 'id' | 'createdAt' | 'updatedAt' | 'ownerId'>
>;
