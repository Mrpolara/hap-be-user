-- A city name plus state is not unique across countries.
-- Vehicle create still stores cities.id. The location API upserts on this triple.
DROP INDEX "cities_name_state_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "cities_name_state_country_idx" ON "cities" USING btree (lower("name"), "state", "country_code");
