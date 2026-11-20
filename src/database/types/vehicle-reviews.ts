import { vehicleReviews } from '@/database/schema';

export type VehicleReview = typeof vehicleReviews.$inferSelect;

export type NewVehicleReview = typeof vehicleReviews.$inferInsert;
