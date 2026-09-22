// src/database/types/users.ts

import { users } from '@/database/schema';

export type User = typeof users.$inferSelect;

export type NewUser = typeof users.$inferInsert;

export type UpdateUser = Partial<
    Omit<NewUser, 'id' | 'createdAt' | 'updatedAt'>
>;
