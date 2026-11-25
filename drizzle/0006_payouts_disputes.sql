-- Phase 6 disputes and payouts. Additive only. No rows are deleted and no balances are rewritten.
-- The disputes table stays the one row per booking that Phase 5 deposit release already reads.
-- New columns are nullable or defaulted so INSERT (booking_id, status) and a resolve that
-- only sets status and resolved_at still mean "no damage".
ALTER TABLE "disputes" ADD COLUMN "opened_by" uuid;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "reason" varchar(500);--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "evidence_document_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "resolution" varchar(2000);--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "resolved_by" uuid;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "deposit_withheld_amount" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "payout_adjustment_amount" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "disputes" DROP CONSTRAINT "disputes_resolved_at_check";--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_status_check" CHECK ((("disputes"."status" = 'open' AND "disputes"."resolved_at" IS NULL AND "disputes"."resolved_by" IS NULL AND "disputes"."resolution" IS NULL AND "disputes"."deposit_withheld_amount" IS NULL AND "disputes"."payout_adjustment_amount" IS NULL) OR ("disputes"."status" = 'resolved' AND "disputes"."resolved_at" IS NOT NULL AND ("disputes"."deposit_withheld_amount" IS NULL OR "disputes"."deposit_withheld_amount" >= 0) AND ("disputes"."payout_adjustment_amount" IS NULL OR "disputes"."payout_adjustment_amount" >= 0))));--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD COLUMN "eligible_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_amount_nonnegative_check" CHECK ("payouts"."amount" >= 0);--> statement-breakpoint
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_amount_nonnegative_check" CHECK ("payout_items"."amount" >= 0);