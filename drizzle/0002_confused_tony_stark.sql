CREATE TABLE "owners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"display_name" varchar(150) NOT NULL,
	"status" "owner_status" DEFAULT 'pending' NOT NULL,
	"verification_status" "verification_status" DEFAULT 'pending' NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "owner_profiles" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "owner_profiles" CASCADE;--> statement-breakpoint
-- ALTER TABLE "owner_documents" DROP CONSTRAINT "owner_documents_owner_id_owner_profiles_id_fk";
--> statement-breakpoint
-- ALTER TABLE "vehicles" DROP CONSTRAINT "vehicles_owner_id_owner_profiles_id_fk";
--> statement-breakpoint
-- ALTER TABLE "payouts" DROP CONSTRAINT "payouts_owner_id_owner_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "country_code" varchar(4);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone_number" varchar(20);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone_e164" varchar(20);--> statement-breakpoint
ALTER TABLE "owners" ADD CONSTRAINT "owners_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "owner_user_id_idx" ON "owners" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "owner_status_idx" ON "owners" USING btree ("status");--> statement-breakpoint
ALTER TABLE "owner_documents" ADD CONSTRAINT "owner_documents_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE restrict ON UPDATE no action;