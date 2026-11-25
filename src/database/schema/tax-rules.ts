/*
 * Country tax rates. Booking create copies the active fraction onto
 * tax_rate_snapshot and tax_amount. Payment capture and refunds use that
 * booking snapshot and do not read this table again, so a later rate change
 * cannot reprice a booking. India v1 is 18% (0.1800). rate is a fraction
 * in [0, 1], not a percent.
 */
import {
    check,
    index,
    numeric,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const taxRules = pgTable(
    'tax_rules',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        countryCode: varchar('country_code', { length: 2 }).notNull(),
        regionCode: varchar('region_code', { length: 10 }),
        rate: numeric('rate', { precision: 5, scale: 4 }).notNull(),
        effectiveFrom: timestamp('effective_from', {
            withTimezone: true,
        }).notNull(),
        effectiveTo: timestamp('effective_to', { withTimezone: true }),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        check(
            'tax_rules_rate_check',
            sql`${table.rate} >= 0 AND ${table.rate} <= 1`,
        ),
        check(
            'tax_rules_effective_range_check',
            sql`${table.effectiveTo} IS NULL OR ${table.effectiveTo} > ${table.effectiveFrom}`,
        ),
        index('tax_rules_country_code_effective_from_idx').on(
            table.countryCode,
            table.effectiveFrom,
        ),
    ],
);
