// src/database/schema/vehicles.ts

import {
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
    priceUnitEnum,
    transmissionEnum,
    vehicleStatusEnum,
    vehicleTypeEnum,
} from './enums';
import { owners } from './owners';

export const vehicles = pgTable(
    'vehicles',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        ownerId: uuid('owner_id')
            .notNull()
            .references(() => owners.id, {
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

        priceUnit: priceUnitEnum('price_unit').notNull(),

        basePrice: numeric('base_price', {
            precision: 12,
            scale: 2,
        }).notNull(),

        vehicleType: vehicleTypeEnum('vehicle_type').notNull(),

        transmission: transmissionEnum('transmission').notNull(),

        fuelType: fuelTypeEnum('fuel_type').notNull(),

        area: varchar('area', {
            length: 100,
        }).notNull(),

        city: varchar('city', {
            length: 100,
        }).notNull(),

        createdAt: timestamp('created_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),

        updatedAt: timestamp('updated_at', {
            withTimezone: true,
        })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        index('vehicles_owner_id_idx').on(table.ownerId),

        index('vehicles_status_idx').on(table.status),
    ],
);
