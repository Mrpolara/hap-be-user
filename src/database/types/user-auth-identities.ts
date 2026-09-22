// src/database/types/user-auth-identities.ts

import { userAuthIdentities } from '@/database/schema';

export type UserAuthIdentity = typeof userAuthIdentities.$inferSelect;

export type NewUserAuthIdentity = typeof userAuthIdentities.$inferInsert;

export type UpdateUserAuthIdentity = Partial<
    Omit<
        NewUserAuthIdentity,
        | 'id'
        | 'createdAt'
        | 'updatedAt'
        | 'userId'
        | 'provider'
        | 'providerSubject'
    >
>;
