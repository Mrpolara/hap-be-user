// src/database/schema/vehicle-extras-features.ts

import {
    integer,
    boolean,
    uniqueIndex,
    index,
    numeric,
    pgTable,
    timestamp,
    uuid,
} from 'drizzle-orm/pg-core';

import { masterFeatures } from './master-features';
import { vehicles } from './vehicles';

export const vehicleExtrasFeatures = pgTable(
    'vehicle_extras_features',
    {
        id: uuid('id').defaultRandom().primaryKey(),

        vehicleId: uuid('vehicle_id')
            .notNull()
            .references(() => vehicles.id, {
                onDelete: 'cascade',
            }),

        extraFeatureId: uuid('extra_feature_id')
            .notNull()
            .references(() => masterFeatures.id, {
                onDelete: 'restrict',
            }),

        maxQuantity: integer('max_quantity').default(1).notNull(),
        isAvailable: boolean('is_available').default(true).notNull(),

        isMandatory: boolean('is_mandatory').default(false).notNull(),

        price: numeric('price', {
            precision: 12,
            scale: 2,
        })
            .default('0')
            .notNull(),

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
        uniqueIndex(
            'vehicle_extras_features_vehicle_id_extra_feature_id_idx',
        ).on(table.vehicleId, table.extraFeatureId),
        index('vehicle_extras_features_vehicle_id_idx').on(table.vehicleId),

        index('vehicle_extras_features_extra_feature_id_idx').on(
            table.extraFeatureId,
        ),
    ],
);
