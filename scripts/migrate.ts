// scripts/migrate.ts

import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import pino from 'pino';

const logger = pino();

export async function runMigrations(pool: Pool): Promise<void> {
    const client = await pool.connect();
    try {
        // The same connection holds the lock and runs every migration.
        await client.query(
            "SELECT pg_advisory_lock(hashtextextended('hap-be:migrations', 0))",
        );
        try {
            await migrate(drizzle(client), { migrationsFolder: './drizzle' });
        } finally {
            await client.query(
                "SELECT pg_advisory_unlock(hashtextextended('hap-be:migrations', 0))",
            );
        }
    } finally {
        client.release();
    }
}

async function main() {
    const pool = new Pool({
        connectionString:
            process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
    });
    try {
        await runMigrations(pool);
        logger.info('Database migrations completed');
    } catch {
        logger.error('Database migration failed');
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

if (require.main === module) void main();
