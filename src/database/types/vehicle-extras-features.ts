// src/database/types/vehicle-extras-features.ts

import { vehicleExtras } from '@/database/schema';

export type VehicleExtraFeature = typeof vehicleExtras.$inferSelect;

export type NewVehicleExtraFeature = typeof vehicleExtras.$inferInsert;

export type UpdateVehicleExtraFeature = Partial<
    Omit<
        NewVehicleExtraFeature,
        'id' | 'createdAt' | 'updatedAt' | 'vehicleId' | 'extraFeatureId'
    >
>;
