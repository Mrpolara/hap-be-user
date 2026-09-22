// src/database/types/payouts.ts

import { payouts } from '@/database/schema';

export type Payout = typeof payouts.$inferSelect;

export type NewPayout = typeof payouts.$inferInsert;

export type UpdatePayout = Partial<
    Omit<NewPayout, 'id' | 'createdAt' | 'updatedAt' | 'ownerId'>
>;
