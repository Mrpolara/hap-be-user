// src/database/types/customer-documents.ts

import { customerDocuments } from '@/database/schema';

export type CustomerDocument = typeof customerDocuments.$inferSelect;

export type NewCustomerDocument = typeof customerDocuments.$inferInsert;

export type UpdateCustomerDocument = Partial<
    Omit<NewCustomerDocument, 'id' | 'createdAt' | 'updatedAt' | 'customerId'>
>;
