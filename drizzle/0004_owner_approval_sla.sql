-- Phase 4 owner-response SLA. Adds one column and one check. No rows are deleted.
-- Existing pending_payment deadlines are left as stored. Approve copies a new deadline.
ALTER TABLE "platform_settings" ADD COLUMN "owner_approval_deadline_minutes" integer DEFAULT 1440 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_owner_approval_deadline_check" CHECK ("platform_settings"."owner_approval_deadline_minutes" > 0);