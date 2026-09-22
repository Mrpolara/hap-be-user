// src/database/types/vehicle-images.ts

import { vehicleImages } from '@/database/schema';

export type VehicleImage = typeof vehicleImages.$inferSelect;

export type NewVehicleImage = typeof vehicleImages.$inferInsert;

export type UpdateVehicleImage = Partial<
    Omit<NewVehicleImage, 'id' | 'createdAt' | 'vehicleId'>
>;
