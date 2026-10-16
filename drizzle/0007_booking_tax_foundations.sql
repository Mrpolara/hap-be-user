CREATE TABLE "tax_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" varchar(2) NOT NULL,
	"region_code" varchar(10),
	"rate" numeric(5, 4) NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tax_rules_rate_check" CHECK ("tax_rules"."rate" >= 0 AND "tax_rules"."rate" <= 1),
	CONSTRAINT "tax_rules_effective_range_check" CHECK ("tax_rules"."effective_to" IS NULL OR "tax_rules"."effective_to" > "tax_rules"."effective_from")
);
--> statement-breakpoint
CREATE TABLE "booking_idempotency" (
	"customer_id" uuid NOT NULL,
	"key" varchar(255) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"booking_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "booking_idempotency" ADD CONSTRAINT "booking_idempotency_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_idempotency" ADD CONSTRAINT "booking_idempotency_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tax_rules_country_code_effective_from_idx" ON "tax_rules" USING btree ("country_code","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_idempotency_customer_id_key_idx" ON "booking_idempotency" USING btree ("customer_id","key");