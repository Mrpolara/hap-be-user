// src/database/types/customer-addresses.ts

import { userAddresses } from '@/database/schema';

export type UserAddress = typeof userAddresses.$inferSelect;

export type NewUserAddress = typeof userAddresses.$inferInsert;

export type UpdateUserAddress = Partial<
    Omit<NewUserAddress, 'id' | 'createdAt' | 'updatedAt' | 'customerId'>
>;
