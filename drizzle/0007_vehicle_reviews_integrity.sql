-- Phase 7 review integrity. Additive trigger only. No row rewrite.
-- Raw inserts and updates must match a completed booking owned by the customer on the same vehicle.
CREATE OR REPLACE FUNCTION vehicle_reviews_enforce_booking_eligibility()
RETURNS TRIGGER AS $$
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
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS vehicle_reviews_booking_eligibility_trg ON vehicle_reviews;
--> statement-breakpoint
CREATE TRIGGER vehicle_reviews_booking_eligibility_trg
BEFORE INSERT OR UPDATE ON vehicle_reviews
FOR EACH ROW
EXECUTE FUNCTION vehicle_reviews_enforce_booking_eligibility();