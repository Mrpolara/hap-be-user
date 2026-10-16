import { Pool } from 'pg';

async function main() {
    const pool = new Pool({
        connectionString:
            process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL,
    });
    try {
        // TODO(production): Replace this provisional 5% rule after an Indian GST
        // professional confirms HAP's self-drive marketplace classification and ITC treatment.
        await pool.query(
            `INSERT INTO tax_rules (country_code, rate, effective_from)
             SELECT 'IN', 0.0500, now()
             WHERE NOT EXISTS (
                 SELECT 1 FROM tax_rules
                 WHERE country_code='IN' AND effective_to IS NULL
             )`,
        );
        process.stdout.write('{"indiaTaxRule":"provisional-5-percent"}\n');
    } finally {
        await pool.end();
    }
}

void main();
