// src/database/types/sessions.ts

import { sessions } from '@/database/schema';

export type Session = typeof sessions.$inferSelect;

export type NewSession = typeof sessions.$inferInsert;

export type UpdateSession = Partial<
    Omit<NewSession, 'id' | 'createdAt' | 'updatedAt' | 'userId'>
>;

export type SessionView = Omit<Session, 'refreshTokenHash'>;
