/*
 * Append-only admin decisions.
 * Vehicle approve and reject, and user-document verify and reject, write
 * one row in the same transaction as the status change. actor_id is the
 * admin loaded from the database, not a client-supplied id.
 */
import {
    pgTable,
    uuid,
    varchar,
    timestamp,
    jsonb,
    index,
} from 'drizzle-orm/pg-core';
import { users } from './users';
export const auditLogs = pgTable(
    'audit_logs',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        actorId: uuid('actor_id').references(() => users.id, {
            onDelete: 'restrict',
        }),
        action: varchar('action', { length: 100 }).notNull(),
        entityType: varchar('entity_type', { length: 100 }).notNull(),
        entityId: uuid('entity_id').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        metadata: jsonb('metadata'),
    },
    (table) => [index('audit_logs_actor_id_idx').on(table.actorId)],
);
