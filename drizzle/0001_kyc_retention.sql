-- Phase 1 retention policy read by the erasure stub.
-- Adds columns only. Does not reset data and does not delete KYC rows.
-- kyc_retention_years is calendar years. The confirmation flag stays false
-- until a human confirms the policy. lawful_hold_reason blocks eligibility.
ALTER TABLE "users" ADD COLUMN "lawful_hold_reason" varchar(500);--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "kyc_retention_years" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "account_erasure_policy_confirmed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_kyc_retention_years_check" CHECK ("platform_settings"."kyc_retention_years" BETWEEN 0 AND 100);
