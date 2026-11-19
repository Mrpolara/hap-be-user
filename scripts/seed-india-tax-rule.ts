import { Pool } from 'pg';

async function main() {
    const pool = new Pool({
        connectionString:
            process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL,
    });
    try {
        // Locked v1 India GST is 18%. Country is the ISO code IN, not a sliced name.
        await pool.query(
            `INSERT INTO tax_rules (country_code, rate, effective_from)
             SELECT 'IN', 0.1800, TIMESTAMPTZ '2026-01-01T00:00:00Z'
             WHERE NOT EXISTS (
                 SELECT 1 FROM tax_rules
                 WHERE country_code='IN' AND effective_to IS NULL
             )`,
        );
        process.stdout.write('{"indiaTaxRule":"gst-18-percent"}\n');
    } finally {
        await pool.end();
    }
}

void main();
