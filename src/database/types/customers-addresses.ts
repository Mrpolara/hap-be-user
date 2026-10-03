// src/database/types/customer-addresses.ts

import { customerAddresses } from '@/database/schema';

export type CustomerAddress = typeof customerAddresses.$inferSelect;

export type NewCustomerAddress = typeof customerAddresses.$inferInsert;

export type UpdateCustomerAddress = Partial<
    Omit<NewCustomerAddress, 'id' | 'createdAt' | 'updatedAt' | 'customerId'>
>;
