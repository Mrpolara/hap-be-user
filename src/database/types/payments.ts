// src/database/types/payments.ts

import { payments } from '@/database/schema';

export type Payment = typeof payments.$inferSelect;

export type NewPayment = typeof payments.$inferInsert;

export type UpdatePayment = Partial<
    Omit<NewPayment, 'id' | 'createdAt' | 'updatedAt' | 'bookingId'>
>;
