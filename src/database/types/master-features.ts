// src/database/types/master-features.ts

import { masterFeatures } from '@/database/schema';

export type MasterFeature = typeof masterFeatures.$inferSelect;

export type NewMasterFeature = typeof masterFeatures.$inferInsert;

export type UpdateMasterFeature = Partial<
    Omit<NewMasterFeature, 'id' | 'createdAt' | 'updatedAt'>
>;
