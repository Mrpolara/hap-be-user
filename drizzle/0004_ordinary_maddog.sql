CREATE TYPE "public"."customer_account_status" AS ENUM('pending', 'active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."customer_kyc_status" AS ENUM('pending', 'under_review', 'verified', 'rejected');--> statement-breakpoint
DROP INDEX "customers_status_idx";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "profile_picture" varchar(1024);--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "account_status" "customer_account_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "kyc_status" "customer_kyc_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
CREATE INDEX "customers_status_idx" ON "customers" USING btree ("account_status");--> statement-breakpoint
ALTER TABLE "customers" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "customers" DROP COLUMN "verification_status";