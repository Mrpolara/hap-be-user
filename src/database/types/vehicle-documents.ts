// src/database/types/vehicle-documents.ts

import { vehicleDocuments } from '@/database/schema';

export type VehicleDocument = typeof vehicleDocuments.$inferSelect;

export type NewVehicleDocument = typeof vehicleDocuments.$inferInsert;

export type UpdateVehicleDocument = Partial<
    Omit<NewVehicleDocument, 'id' | 'createdAt' | 'updatedAt' | 'vehicleId'>
>;
