// src/database/types/owner-profiles.ts

import { owners } from '@/database/schema';

export type OwnerProfile = typeof owners.$inferSelect;

export type NewOwnerProfile = typeof owners.$inferInsert;

export type UpdateOwnerProfile = Partial<
    Omit<NewOwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'userId'>
>;
