// src/database/types/customer-documents.ts

import { userDocuments } from '@/database/schema';

export type UserDocument = typeof userDocuments.$inferSelect;

export type NewUserDocument = typeof userDocuments.$inferInsert;

export type UpdateUserDocument = Partial<
    Omit<NewUserDocument, 'id' | 'createdAt' | 'updatedAt' | 'customerId'>
>;
