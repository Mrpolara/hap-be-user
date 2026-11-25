/*
 * Owner fleet rows.
 * status follows vehicle_status: draft or rejected, then pending_verification,
 * then admin active or rejected. The owner toggles only active and inactive.
 * registration_number_normalized is the generated identity key. A second
 * vehicle with the same normalized plate is a conflict.
 */
import { sql } from 'drizzle-orm';
import { cities } from './cities';
import { users } from './users';
import {
    boolean,
    check,
    uniqueIndex,
    index,
    integer,
    numeric,
    pgTable,
    timestamp,
    uuid,
    varchar,
} from 'drizzle-orm/pg-core';

import {
    fuelTypeEnum,
    transmissionEnum,
    vehicleStatusEnum,
    vehicleTypeEnum,
} from './enums';
import { ownerProfiles } from './owner-profiles';

export const vehicles = pgTable(
    'vehicles',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        ownerId: uuid('owner_id')
            .notNull()
            .references(() => ownerProfiles.userId, {
                onDelete: 'restrict',
            }),

        brand: varchar('brand', {
            length: 100,
        }).notNull(),

        model: varchar('model', {
            length: 100,
        }).notNull(),

        registrationNumber: varchar('registration_number', {
            length: 30,
        })
            .notNull()
            .unique(),

        manufacturingYear: integer('manufacturing_year').notNull(),

        seatingCapacity: integer('seating_capacity').notNull(),

        status: vehicleStatusEnum('status').default('draft').notNull(),

        color: varchar('color', {
            length: 50,
        }).notNull(),

        dailyRate: numeric('daily_rate', {
            precision: 12,
            scale: 2,
        }).notNull(),

        securityDeposit: numeric('security_deposit', {
            precision: 12,
            scale: 2,
        })
            .default('0')
            .notNull(),
        latitude: numeric('latitude', { precision: 9, scale: 6 }),
        longitude: numeric('longitude', { precision: 9, scale: 6 }),
        commercialUse: boolean('commercial_use').default(false).notNull(),
        submittedAt: timestamp('submitted_at', { withTimezone: true }),
        reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
        reviewedBy: uuid('reviewed_by').references(() => users.id, {
            onDelete: 'restrict',
        }),
        rejectionReason: varchar('rejection_reason', { length: 500 }),
        registrationNumberNormalized: varchar(
            'registration_number_normalized',
            { length: 30 },
        ).generatedAlwaysAs(
            sql`upper(regexp_replace(registration_number, '[[:space:]]', '', 'g'))`,
        ),
        vehicleType: vehicleTypeEnum('vehicle_type').notNull(),

        transmission: transmissionEnum('transmission').notNull(),

        fuelType: fuelTypeEnum('fuel_type').notNull(),

        area: varchar('area', {
            length: 100,
        }).notNull(),

        cityId: uuid('city_id').references(() => cities.id, {
            onDelete: 'restrict',
        }),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),

        updatedAt: timestamp('updated_at', {
            withTimezone: true,
        })
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        check(
            'vehicles_manufacturing_year_check',
            sql`${table.manufacturingYear} BETWEEN 1900 AND extract(year FROM (now() AT TIME ZONE 'UTC'))::integer + 1`,
        ),
        index('vehicles_owner_id_idx').on(table.ownerId),

        index('vehicles_status_idx').on(table.status),
        index('vehicles_city_id_idx').on(table.cityId),
        uniqueIndex('vehicles_registration_number_normalized_idx').on(
            table.registrationNumberNormalized,
        ),
        check('vehicles_daily_rate_check', sql`${table.dailyRate} > 0`),
        check(
            'vehicles_security_deposit_check',
            sql`${table.securityDeposit} >= 0`,
        ),
        check(
            'vehicles_seating_capacity_check',
            sql`${table.seatingCapacity} > 0`,
        ),
        check(
            'vehicles_latitude_check',
            sql`${table.latitude} BETWEEN -90 AND 90`,
        ),
        check(
            'vehicles_longitude_check',
            sql`${table.longitude} BETWEEN -180 AND 180`,
        ),
        check(
            'vehicles_location_check',
            sql`${table.status} = 'draft' OR (${table.latitude} IS NOT NULL AND ${table.longitude} IS NOT NULL AND ${table.cityId} IS NOT NULL)`,
        ),
        index('vehicles_location_earth_idx')
            .using(
                'gist',
                sql`ll_to_earth(${table.latitude}::float8, ${table.longitude}::float8)`,
            )
            .where(
                sql`${table.status} = 'active' AND ${table.latitude} IS NOT NULL AND ${table.longitude} IS NOT NULL`,
            ),
    ],
);
