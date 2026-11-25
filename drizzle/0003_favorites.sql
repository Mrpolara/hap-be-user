-- Phase 3 favorites. Unique (user_id, vehicle_id). Does not delete or rewrite rows.
-- The platform_settings checks are recreated with the same cardinality predicate
-- so this snapshot matches drizzle-kit. No settings values change.
CREATE TABLE "favorites" (
	"user_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "favorites_user_id_vehicle_id_pk" PRIMARY KEY("user_id","vehicle_id")
);
--> statement-breakpoint
ALTER TABLE "platform_settings" DROP CONSTRAINT "platform_settings_private_doc_types_check";--> statement-breakpoint
ALTER TABLE "platform_settings" DROP CONSTRAINT "platform_settings_commercial_doc_types_check";--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "favorites_vehicle_id_idx" ON "favorites" USING btree ("vehicle_id");--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_private_doc_types_check" CHECK (cardinality("platform_settings"."required_vehicle_document_types") >= 1);--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_commercial_doc_types_check" CHECK (cardinality("platform_settings"."required_commercial_vehicle_document_types") >= 1);