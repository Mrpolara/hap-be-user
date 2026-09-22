// src/database/types/master-features.ts

import { extraFeatures } from '@/database/schema';

export type MasterFeature = typeof extraFeatures.$inferSelect;

export type NewMasterFeature = typeof extraFeatures.$inferInsert;

export type UpdateMasterFeature = Partial<
    Omit<NewMasterFeature, 'id' | 'createdAt' | 'updatedAt'>
>;
