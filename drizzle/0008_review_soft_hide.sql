-- Phase 7 admin soft-hide. Additive. Existing rows stay visible because hidden_at is null.
-- The eligibility function is replaced with a fixed search_path. The existing trigger stays attached.
CREATE OR REPLACE FUNCTION vehicle_reviews_enforce_booking_eligibility()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM bookings b
        WHERE b.id = NEW.booking_id
          AND b.status = 'completed'
          AND b.customer_id = NEW.customer_id
          AND b.vehicle_id = NEW.vehicle_id
    ) THEN
        RAISE EXCEPTION 'vehicle_reviews booking eligibility failed'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;
--> statement-breakpoint
ALTER TABLE "vehicle_reviews" ADD COLUMN "hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vehicle_reviews" ADD COLUMN "hidden_by" uuid;--> statement-breakpoint
ALTER TABLE "vehicle_reviews" ADD CONSTRAINT "vehicle_reviews_hidden_by_users_id_fk" FOREIGN KEY ("hidden_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_reviews" ADD CONSTRAINT "vehicle_reviews_hidden_pair_check" CHECK ((("vehicle_reviews"."hidden_at" IS NULL AND "vehicle_reviews"."hidden_by" IS NULL) OR ("vehicle_reviews"."hidden_at" IS NOT NULL AND "vehicle_reviews"."hidden_by" IS NOT NULL)));
