CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
CREATE UNIQUE INDEX user_documents_user_id_document_type_idx
ON user_documents (user_id, document_type)
WHERE status IN ('pending', 'under_review', 'verified');
--> statement-breakpoint
CREATE UNIQUE INDEX user_addresses_user_id_is_default_idx
ON user_addresses (user_id) WHERE is_default;
--> statement-breakpoint
CREATE UNIQUE INDEX vehicle_images_vehicle_id_is_primary_idx
ON vehicle_images (vehicle_id) WHERE is_primary;
--> statement-breakpoint
ALTER TABLE vehicle_availability_blocks ADD CONSTRAINT vehicle_availability_blocks_no_overlap
EXCLUDE USING gist (vehicle_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&);
--> statement-breakpoint
ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
EXCLUDE USING gist (vehicle_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&)
WHERE (status IN ('pending_payment', 'pending_owner_approval', 'confirmed', 'active'));
