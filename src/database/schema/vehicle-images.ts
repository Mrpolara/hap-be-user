/*
 * Gallery rows for one vehicle.
 * Sort position and the primary flag are per-vehicle uniqueness rules.
 * The owner vehicle service assigns the next sort_order under the vehicle
 * lock and clears the previous primary before marking another.
 */
import { sql } from 'drizzle-orm';
import {
    boolean,
    uniqueIndex,
    index,
    integer,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import { vehicles } from './vehicles';

export const vehicleImages = pgTable(
    'vehicle_images',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        vehicleId: uuid('vehicle_id')
            .notNull()
            .references(() => vehicles.id, {
                onDelete: 'cascade',
            }),

        storageKey: varchar('storage_key', {
            length: 500,
        }).notNull(),

        sortOrder: integer('sort_order').default(0).notNull(),

        isPrimary: boolean('is_primary').default(false).notNull(),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        /*
         * One sort_order per vehicle. The service takes the next value
         * under the vehicle row lock. A duplicate position is a conflict.
         */
        uniqueIndex('vehicle_images_vehicle_id_sort_order_idx').on(
            table.vehicleId,
            table.sortOrder,
        ),
        /*
         * One primary image per vehicle. Non-primary rows are unlimited.
         * The service clears the previous primary before marking the next.
         */
        uniqueIndex('vehicle_images_vehicle_id_is_primary_idx')
            .on(table.vehicleId)
            .where(sql`${table.isPrimary}`),
        index('vehicle_images_vehicle_id_idx').on(table.vehicleId),
    ],
);
