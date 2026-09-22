// src/database/types/bookings.ts

import { bookings } from '@/database/schema';

export type Booking = typeof bookings.$inferSelect;

export type NewBooking = typeof bookings.$inferInsert;

export type UpdateBooking = Partial<
    Omit<NewBooking, 'id' | 'createdAt' | 'updatedAt'>
>;
