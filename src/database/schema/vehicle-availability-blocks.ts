/*
 * Owner blocks on a vehicle. The exclusion constraint stops two blocks from
 * overlapping. A booking and a block are in different tables, so that cross
 * check is the vehicle row lock plus the half-open overlap query.
 */
import { sql } from 'drizzle-orm';
import {
    pgTable,
    uuid,
    timestamp,
    varchar,
    index,
    check,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { vehicles } from './vehicles';
export const vehicleAvailabilityBlocks = pgTable(
    'vehicle_availability_blocks',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        vehicleId: uuid('vehicle_id')
            .notNull()
            .references(() => vehicles.id, { onDelete: 'restrict' }),
        startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
        endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
        reason: varchar('reason', { length: 500 }),
        createdBy: uuid('created_by')
            .notNull()
            .references(() => users.id, { onDelete: 'restrict' }),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        index('vehicle_availability_blocks_vehicle_id_idx').on(table.vehicleId),
        check(
            'vehicle_availability_blocks_time_check',
            sql`${table.endsAt} > ${table.startsAt}`,
        ),
        // Exclusion constraint vehicle_availability_blocks_no_overlap is
        // appended in the baseline SQL. drizzle-orm 0.45 cannot emit it.
    ],
);
