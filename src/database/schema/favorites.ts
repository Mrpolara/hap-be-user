/*
 * One favorite per user and vehicle.
 * Discovery reads this table. Add, remove, and list use the favorites module.
 * onDelete restrict keeps a user or vehicle row from disappearing while a
 * favorite still points at it. An erasure job has to remove these rows first.
 */
import {
    index,
    pgTable,
    primaryKey,
    timestamp,
    uuid,
} from 'drizzle-orm/pg-core';

import { users } from './users';
import { vehicles } from './vehicles';

export const favorites = pgTable(
    'favorites',
    {
        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'restrict' }),
        vehicleId: uuid('vehicle_id')
            .notNull()
            .references(() => vehicles.id, { onDelete: 'restrict' }),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        primaryKey({
            name: 'favorites_user_id_vehicle_id_pk',
            columns: [table.userId, table.vehicleId],
        }),
        index('favorites_vehicle_id_idx').on(table.vehicleId),
    ],
);
