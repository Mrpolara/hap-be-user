import { Pool } from 'pg';

/*
 * Seeds master_features when the catalog is empty.
 * Names only — no pricing. Safe to re-run (no-op when rows exist).
 */
const DEFAULTS: readonly { name: string; description: string }[] = [
    { name: 'Helmet', description: 'Safety helmet available with the vehicle' },
    {
        name: 'Phone holder',
        description: 'Mount for a mobile phone on the handlebar',
    },
    { name: 'USB charger', description: 'On-board USB charging port' },
    {
        name: 'Rain cover',
        description: 'Rain protection cover for rider or vehicle',
    },
    {
        name: 'Spare tyre',
        description: 'Spare tyre or puncture kit available',
    },
];

async function main() {
    const pool = new Pool({
        connectionString:
            process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL,
    });
    try {
        const { rows } = await pool.query<{ total: string }>(
            `SELECT count(*)::text AS total FROM master_features`,
        );
        const total = Number(rows[0]?.total ?? 0);
        if (total > 0) {
            process.stdout.write(
                JSON.stringify({ masterFeatures: 'already-seeded', total }) +
                    '\n',
            );
            return;
        }
        let inserted = 0;
        for (const seed of DEFAULTS) {
            const result = await pool.query(
                `INSERT INTO master_features (name, description, is_active)
                 VALUES ($1, $2, true)
                 ON CONFLICT DO NOTHING`,
                [seed.name, seed.description],
            );
            inserted += result.rowCount ?? 0;
        }
        process.stdout.write(
            JSON.stringify({ masterFeatures: 'seeded', inserted }) + '\n',
        );
    } finally {
        await pool.end();
    }
}

void main();
