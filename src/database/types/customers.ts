// src/database/types/customers.ts

import { customers } from '@/database/schema';

export type Customer = typeof customers.$inferSelect;

export type NewCustomer = typeof customers.$inferInsert;

export type UpdateCustomer = Partial<
    Omit<NewCustomer, 'id' | 'createdAt' | 'updatedAt' | 'userId'>
>;
