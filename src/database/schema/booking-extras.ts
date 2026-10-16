import {
    pgTable,
    uuid,
    varchar,
    numeric,
    integer,
    uniqueIndex,
} from 'drizzle-orm/pg-core';
import { bookings } from './bookings';
import { masterFeatures } from './master-features';
export const bookingExtras = pgTable(
    'booking_extras',
    {
        id: uuid('id').defaultRandom().primaryKey(),
        bookingId: uuid('booking_id')
            .notNull()
            .references(() => bookings.id, { onDelete: 'restrict' }),
        extraFeatureId: uuid('extra_feature_id')
            .notNull()
            .references(() => masterFeatures.id, { onDelete: 'restrict' }),
        nameSnapshot: varchar('name_snapshot', { length: 100 }).notNull(),
        unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
        quantity: integer('quantity').notNull(),
        lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
    },
    (table) => [
        uniqueIndex('booking_extras_booking_id_extra_feature_id_idx').on(
            table.bookingId,
            table.extraFeatureId,
        ),
    ],
);
