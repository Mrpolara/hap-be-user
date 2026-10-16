CREATE EXTENSION IF NOT EXISTS cube;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS earthdistance;
--> statement-breakpoint
CREATE INDEX vehicles_location_earth_idx
ON vehicles USING gist (ll_to_earth(latitude::float8, longitude::float8))
WHERE status = 'active' AND latitude IS NOT NULL AND longitude IS NOT NULL;
