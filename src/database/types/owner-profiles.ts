// src/database/types/owner-profiles.ts

import { ownerProfiles } from '@/database/schema';

export type OwnerProfile = typeof ownerProfiles.$inferSelect;

export type NewOwnerProfile = typeof ownerProfiles.$inferInsert;

export type UpdateOwnerProfile = Partial<
    Omit<NewOwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'userId'>
>;
