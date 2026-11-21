import { sql } from 'drizzle-orm';
import {
    pgTable,
    uuid,
    varchar,
    char,
    numeric,
    boolean,
    uniqueIndex,
    check,
} from 'drizzle-orm/pg-core';
export const cities = pgTable(
    'cities',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        name: varchar('name', { length: 100 }).notNull(),
        state: varchar('state', { length: 100 }).notNull(),
        country: varchar('country', { length: 100 }).default('India').notNull(),
        countryCode: char('country_code', { length: 2 })
            .notNull()
            .default('IN'),
        slug: varchar('slug', { length: 150 }).notNull(),
        latitude: numeric('latitude', { precision: 9, scale: 6 }).notNull(),
        longitude: numeric('longitude', { precision: 9, scale: 6 }).notNull(),
        isActive: boolean('is_active').default(true).notNull(),
    },
    (table) => [
        uniqueIndex('cities_slug_idx').on(table.slug),
        /*
         * Same city and state names can exist in two countries. The catalog
         * resolve path upserts on this triple, not on name and state alone.
         */
        uniqueIndex('cities_name_state_country_idx').on(
            sql`lower(${table.name})`,
            table.state,
            table.countryCode,
        ),
        check(
            'cities_latitude_check',
            sql`${table.latitude} BETWEEN -90 AND 90`,
        ),
        check(
            'cities_longitude_check',
            sql`${table.longitude} BETWEEN -180 AND 180`,
        ),
        check(
            'cities_country_code_check',
            sql`${table.countryCode} ~ '^[A-Z]{2}$'`,
        ),
    ],
);
