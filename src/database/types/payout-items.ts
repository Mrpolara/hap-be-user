// src/database/types/payout-items.ts

import { payoutItems } from '@/database/schema';

export type PayoutItem = typeof payoutItems.$inferSelect;

export type NewPayoutItem = typeof payoutItems.$inferInsert;

export type UpdatePayoutItem = Partial<
    Omit<NewPayoutItem, 'id' | 'createdAt' | 'payoutId' | 'bookingId'>
>;
