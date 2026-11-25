import { disputes } from '@/database/schema';

export type Dispute = typeof disputes.$inferSelect;

export type NewDispute = typeof disputes.$inferInsert;
