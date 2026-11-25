/*
 * Discovery benchmark seed. TRUNCATEs catalog tables and inserts COUNT active
 * vehicles around Ahmedabad. Never aim this script at production or shared
 * development data. Use a disposable database and a migration-capable role.
 */
import { Pool } from 'pg';

const COUNT = 50_000;

async function main() {
    const pool = new Pool({
        connectionString:
            process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL,
    });
    try {
        await pool.query(`TRUNCATE vehicle_reviews, vehicle_images, vehicle_documents,
            vehicle_availability_blocks, bookings, vehicles, owner_profiles, cities, users CASCADE`);
        const { rows: owners } = await pool.query<{ id: string }>(
            `INSERT INTO users (status, phone_e164) VALUES ('active', '+910000000001') RETURNING id`,
        );
        const ownerId = owners[0].id;
        await pool.query(
            `INSERT INTO user_roles (user_id, role) VALUES ($1, 'owner')`,
            [ownerId],
        );
        await pool.query(
            `INSERT INTO owner_profiles (user_id, display_name) VALUES ($1, 'Discovery benchmark owner')`,
            [ownerId],
        );
        const { rows: cities } = await pool.query<{ id: string }>(
            `INSERT INTO cities (name, state, slug, latitude, longitude)
             VALUES ('Ahmedabad', 'Gujarat', 'ahmedabad-benchmark', 23.0225, 72.5714) RETURNING id`,
        );
        await pool.query(
            `INSERT INTO vehicles (
                owner_id, brand, model, registration_number, manufacturing_year,
                seating_capacity, status, color, daily_rate, vehicle_type,
                transmission, fuel_type, area, city_id, latitude, longitude
            )
            SELECT $1, 'HAP', 'Benchmark ' || n, 'HB' || lpad(n::text, 8, '0'),
                2024, 4, 'active', 'Blue', 500 + (n % 2500), 'car', 'automatic',
                'electric', 'Benchmark Area', $2,
                8 + ((n % 2800)::numeric / 100),
                68 + (((n / 2800) % 2900)::numeric / 100)
            FROM generate_series(1, $3) AS n`,
            [ownerId, cities[0].id, COUNT],
        );
        process.stdout.write(
            JSON.stringify({ seededActiveVehicles: COUNT }) + '\n',
        );
    } finally {
        await pool.end();
    }
}

void main();
