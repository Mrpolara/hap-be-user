// src/database/types/vehicles.ts

import { vehicles } from '@/database/schema';

export type Vehicle = typeof vehicles.$inferSelect;

export type NewVehicle = typeof vehicles.$inferInsert;

export type UpdateVehicle = Partial<
    Omit<
        NewVehicle,
        'id' | 'createdAt' | 'updatedAt' | 'ownerId' | 'registrationNumber'
    >
>;
