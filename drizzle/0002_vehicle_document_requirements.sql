-- Phase 2 legal vehicle documents.
-- Adds the config lists and widens document_number so AES-GCM ciphertext fits.
-- Does not delete rows, does not rewrite the baseline, and does not reset data.
-- Existing plaintext numbers stay readable. New writes store v1 ciphertext.
ALTER TABLE "vehicle_documents" ALTER COLUMN "document_number" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "required_vehicle_document_types" "vehicle_document_type"[] DEFAULT ARRAY['rc','insurance','puc']::vehicle_document_type[] NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "required_commercial_vehicle_document_types" "vehicle_document_type"[] DEFAULT ARRAY['rc','insurance','puc','commercial_permit']::vehicle_document_type[] NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_private_doc_types_check" CHECK (cardinality("required_vehicle_document_types") >= 1);--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_commercial_doc_types_check" CHECK (cardinality("required_commercial_vehicle_document_types") >= 1);
