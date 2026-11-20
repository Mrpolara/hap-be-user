-- Phase 5 payments. Additive only. No rows are deleted and no balances are rewritten.
-- no_show is the missed-pickup status. disputed is reserved and does not hold inventory.
-- New enum values are not used in this file. PostgreSQL applies them after commit.
ALTER TYPE "public"."booking_status" ADD VALUE IF NOT EXISTS 'no_show';--> statement-breakpoint
ALTER TYPE "public"."booking_status" ADD VALUE IF NOT EXISTS 'disputed';--> statement-breakpoint
CREATE TYPE "public"."deposit_status" AS ENUM('uncollected', 'held', 'released');--> statement-breakpoint
CREATE TYPE "public"."refund_kind" AS ENUM('rental_tax', 'deposit');--> statement-breakpoint
CREATE TYPE "public"."refund_status" AS ENUM('pending', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('open', 'resolved');--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "picked_up_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "vehicle_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "deposit_status" "deposit_status" DEFAULT 'uncollected' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_currency_inr_check" CHECK ("bookings"."currency" = 'INR');--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_amount_check" CHECK ("bookings"."total_amount" = "bookings"."rental_amount" + "bookings"."extras_amount" + "bookings"."tax_amount" + "bookings"."deposit_amount");--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "provider_order_id" varchar(255);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_currency_inr_check" CHECK ("payments"."currency" = 'INR');--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive_check" CHECK ("payments"."amount" > 0);--> statement-breakpoint
CREATE UNIQUE INDEX "payments_provider_order_id_idx" ON "payments" USING btree ("provider","provider_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_one_collectible_per_booking_idx" ON "payments" USING btree ("booking_id") WHERE "payments"."status" IN ('pending', 'processing', 'succeeded', 'refunded');--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"payment_id" uuid NOT NULL,
	"kind" "refund_kind" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" char(3) DEFAULT 'INR' NOT NULL,
	"status" "refund_status" DEFAULT 'pending' NOT NULL,
	"provider" varchar(50) NOT NULL,
	"provider_refund_id" varchar(255),
	"idempotency_key" varchar(255) NOT NULL,
	"failure_code" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_amount_check" CHECK ("refunds"."amount" >= 0),
	CONSTRAINT "refunds_currency_inr_check" CHECK ("refunds"."currency" = 'INR')
);--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"status" "dispute_status" DEFAULT 'open' NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "disputes_resolved_at_check" CHECK (("disputes"."status" = 'open' AND "disputes"."resolved_at" IS NULL) OR ("disputes"."status" = 'resolved' AND "disputes"."resolved_at" IS NOT NULL))
);--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "refunds_booking_kind_idx" ON "refunds" USING btree ("booking_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "refunds_idempotency_key_idx" ON "refunds" USING btree ("idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "refunds_provider_refund_id_idx" ON "refunds" USING btree ("provider","provider_refund_id");--> statement-breakpoint
CREATE UNIQUE INDEX "disputes_booking_id_idx" ON "disputes" USING btree ("booking_id");