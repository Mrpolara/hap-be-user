import { relations } from 'drizzle-orm';
import { users } from './users';
import { userRoles } from './user-roles';
import { userAddresses } from './user-addresses';
import { userDocuments } from './user-documents';
import { ownerProfiles } from './owner-profiles';
import { sessions } from './sessions';
export const usersRelations = relations(users, ({ many, one }) => ({
    roles: many(userRoles, { relationName: 'roleUser' }),
    addresses: many(userAddresses),
    documents: many(userDocuments, { relationName: 'documentUser' }),
    sessions: many(sessions),
    ownerProfile: one(ownerProfiles, {
        fields: [users.id],
        references: [ownerProfiles.userId],
    }),
}));
export const userRolesRelations = relations(userRoles, ({ one }) => ({
    user: one(users, {
        fields: [userRoles.userId],
        references: [users.id],
        relationName: 'roleUser',
    }),
}));
export const userAddressesRelations = relations(userAddresses, ({ one }) => ({
    user: one(users, {
        fields: [userAddresses.userId],
        references: [users.id],
    }),
}));
export const userDocumentsRelations = relations(userDocuments, ({ one }) => ({
    user: one(users, {
        fields: [userDocuments.userId],
        references: [users.id],
        relationName: 'documentUser',
    }),
}));
export const sessionsRelations = relations(sessions, ({ one }) => ({
    user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));
