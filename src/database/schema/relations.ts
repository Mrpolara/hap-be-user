// src/database/schema/relations.ts

import { relations } from 'drizzle-orm';

import { bookings } from './bookings';
import { customerAddresses } from './customer-addresses';
import { customerDocuments } from './customer-documents';
import { customers } from './customers';
import { masterFeatures } from './master-features';
import { ownerDocuments } from './owner-documents';
import { owners } from './owners';
import { payments } from './payments';
import { payoutItems } from './payout-items';
import { payouts } from './payouts';
import { sessions } from './sessions';
import { userAuthIdentities } from './user-auth-identities';
import { users } from './users';
import { vehicleDocuments } from './vehicle-documents';
import { vehicleExtrasFeatures } from './vehicle-extras-features';
import { vehicleImages } from './vehicle-images';
import { vehicles } from './vehicles';

/**
 * users
 *
 * 1 : 1  -> customer
 * 1 : 1  -> owner
 * 1 : N  -> auth identities
 * 1 : N  -> sessions
 */
export const usersRelations = relations(users, ({ one, many }) => ({
    customer: one(customers, {
        fields: [users.id],
        references: [customers.userId],
    }),

    owner: one(owners, {
        fields: [users.id],
        references: [owners.userId],
    }),

    authIdentities: many(userAuthIdentities),

    sessions: many(sessions),
}));

/**
 * customers
 *
 * N : 1  -> user
 * 1 : N  -> documents
 * 1 : N  -> addresses
 * 1 : N  -> bookings
 */
export const customersRelations = relations(customers, ({ one, many }) => ({
    user: one(users, {
        fields: [customers.userId],
        references: [users.id],
    }),

    documents: many(customerDocuments),

    addresses: many(customerAddresses),

    bookings: many(bookings),
}));

/**
 * customer_documents
 *
 * N : 1 -> customer
 */
export const customerDocumentsRelations = relations(
    customerDocuments,
    ({ one }) => ({
        customer: one(customers, {
            fields: [customerDocuments.customerId],
            references: [customers.id],
        }),
    }),
);

/**
 * customer_addresses
 *
 * N : 1 -> customer
 */
export const customerAddressesRelations = relations(
    customerAddresses,
    ({ one }) => ({
        customer: one(customers, {
            fields: [customerAddresses.customerId],
            references: [customers.id],
        }),
    }),
);

/**
 * user_auth_identities
 *
 * N : 1 -> user
 */
export const userAuthIdentitiesRelations = relations(
    userAuthIdentities,
    ({ one }) => ({
        user: one(users, {
            fields: [userAuthIdentities.userId],
            references: [users.id],
        }),
    }),
);

/**
 * sessions
 *
 * N : 1 -> user
 */
export const sessionsRelations = relations(sessions, ({ one }) => ({
    user: one(users, {
        fields: [sessions.userId],
        references: [users.id],
    }),
}));

/**
 * owners
 *
 * N : 1 -> user
 * 1 : N -> documents
 * 1 : N -> vehicles
 * 1 : N -> payouts
 */
export const ownersRelations = relations(owners, ({ one, many }) => ({
    user: one(users, {
        fields: [owners.userId],
        references: [users.id],
    }),

    documents: many(ownerDocuments),

    vehicles: many(vehicles),

    payouts: many(payouts),
}));

/**
 * owner_documents
 *
 * N : 1 -> owner
 */
export const ownerDocumentsRelations = relations(ownerDocuments, ({ one }) => ({
    owner: one(owners, {
        fields: [ownerDocuments.ownerId],
        references: [owners.id],
    }),
}));

/**
 * vehicles
 *
 * N : 1 -> owner
 * 1 : N -> documents
 * 1 : N -> images
 * 1 : N -> extra-feature assignments
 * 1 : N -> bookings
 */
export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
    owner: one(owners, {
        fields: [vehicles.ownerId],
        references: [owners.id],
    }),

    documents: many(vehicleDocuments),

    images: many(vehicleImages),

    extraFeatures: many(vehicleExtrasFeatures),

    bookings: many(bookings),
}));

/**
 * vehicle_documents
 *
 * N : 1 -> vehicle
 */
export const vehicleDocumentsRelations = relations(
    vehicleDocuments,
    ({ one }) => ({
        vehicle: one(vehicles, {
            fields: [vehicleDocuments.vehicleId],
            references: [vehicles.id],
        }),
    }),
);

/**
 * vehicle_images
 *
 * N : 1 -> vehicle
 */
export const vehicleImagesRelations = relations(vehicleImages, ({ one }) => ({
    vehicle: one(vehicles, {
        fields: [vehicleImages.vehicleId],
        references: [vehicles.id],
    }),
}));

/**
 * master_features
 *
 * 1 : N -> vehicle extra-feature assignments
 */
export const masterFeaturesRelations = relations(
    masterFeatures,
    ({ many }) => ({
        vehicleAssignments: many(vehicleExtrasFeatures),
    }),
);

/**
 * vehicle_extras_features
 *
 * N : 1 -> vehicle
 * N : 1 -> master feature
 */
export const vehicleExtrasFeaturesRelations = relations(
    vehicleExtrasFeatures,
    ({ one }) => ({
        vehicle: one(vehicles, {
            fields: [vehicleExtrasFeatures.vehicleId],
            references: [vehicles.id],
        }),

        masterFeature: one(masterFeatures, {
            fields: [vehicleExtrasFeatures.extraFeatureId],
            references: [masterFeatures.id],
        }),
    }),
);

/**
 * bookings
 *
 * N : 1 -> customer
 * N : 1 -> vehicle
 * 1 : N -> payments
 * 1 : 1 -> payout item
 */
export const bookingsRelations = relations(bookings, ({ one, many }) => ({
    customer: one(customers, {
        fields: [bookings.customerId],
        references: [customers.id],
    }),

    vehicle: one(vehicles, {
        fields: [bookings.vehicleId],
        references: [vehicles.id],
    }),

    payments: many(payments),

    payoutItem: one(payoutItems),
}));

/**
 * payments
 *
 * N : 1 -> booking
 */
export const paymentsRelations = relations(payments, ({ one }) => ({
    booking: one(bookings, {
        fields: [payments.bookingId],
        references: [bookings.id],
    }),
}));

/**
 * payouts
 *
 * N : 1 -> owner
 * 1 : N -> payout items
 */
export const payoutsRelations = relations(payouts, ({ one, many }) => ({
    owner: one(owners, {
        fields: [payouts.ownerId],
        references: [owners.id],
    }),

    items: many(payoutItems),
}));

/**
 * payout_items
 *
 * N : 1 -> payout
 * 1 : 1 -> booking
 *
 * booking_id is UNIQUE, so a booking can have
 * at most one payout item.
 */
export const payoutItemsRelations = relations(payoutItems, ({ one }) => ({
    payout: one(payouts, {
        fields: [payoutItems.payoutId],
        references: [payouts.id],
    }),

    booking: one(bookings, {
        fields: [payoutItems.bookingId],
        references: [bookings.id],
    }),
}));
