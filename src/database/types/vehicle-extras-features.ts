// src/database/types/vehicle-extras-features.ts

import { vehicleExtrasFeatures } from '@/database/schema';

export type VehicleExtraFeature = typeof vehicleExtrasFeatures.$inferSelect;

export type NewVehicleExtraFeature = typeof vehicleExtrasFeatures.$inferInsert;

export type UpdateVehicleExtraFeature = Partial<
    Omit<
        NewVehicleExtraFeature,
        'id' | 'createdAt' | 'updatedAt' | 'vehicleId' | 'extraFeatureId'
    >
>;
