/*
 * Release migration entrypoint.
 * Holds one advisory lock on the same connection that runs Drizzle, then
 * ensures btree_gist, cube, and earthdistance. earthdistance is not trusted:
 * a superuser must create it once before the migration role can use it.
 */
import 'dotenv/config';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import pino from 'pino';

import {
    grantRuntimePrivileges,
    runtimeRoleFromDatabaseUrl,
} from '../src/database/runtime-grants';

const logger = pino();

const REQUIRED_EXTENSIONS = ['btree_gist', 'cube', 'earthdistance'] as const;

/*
 * earthdistance is not a trusted extension. A superuser must create it once
 * when it is missing. IF NOT EXISTS succeeds for the migration role after that.
 */
export async function ensureMigrationExtensions(
    client: PoolClient,
): Promise<void> {
    for (const name of REQUIRED_EXTENSIONS) {
        try {
            await client.query(`CREATE EXTENSION IF NOT EXISTS ${name}`);
        } catch (error) {
            const code =
                typeof error === 'object' && error && 'code' in error
                    ? error.code
                    : undefined;
            if (code !== '42501') throw error;
            const existing = await client.query(
                'SELECT 1 FROM pg_extension WHERE extname = $1',
                [name],
            );
            if (existing.rowCount) continue;
            throw new Error(
                `Postgres extension ${name} is required and this role cannot create it. A superuser must run CREATE EXTENSION ${name} once on this database.`,
            );
        }
    }
}

export async function runMigrations(pool: Pool): Promise<void> {
    const client = await pool.connect();
    try {
        /*
         * The same connection holds the lock and runs every migration.
         * A second release process waits instead of applying the baseline twice.
         */
        await client.query(
            "SELECT pg_advisory_lock(hashtextextended('hap-be:migrations', 0))",
        );
        try {
            await ensureMigrationExtensions(client);
            await migrate(drizzle(client, { logger: true }), {
                migrationsFolder: './drizzle',
            });
            const runtimeRole = runtimeRoleFromDatabaseUrl(
                process.env.DATABASE_URL,
            );
            if (runtimeRole) {
                await grantRuntimePrivileges(client, runtimeRole);
            }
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
    console.log('Database migration started');
    const pool = new Pool({
        connectionString:
            process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
        // ssl: {
        //     rejectUnauthorized: false,
        // },
    });
    try {
        await runMigrations(pool);
        logger.info('Database migrations completed');
    } catch (error) {
        logger.error({ err: error }, 'Database migration failed');
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
    console.log('Database migration complted');
}

if (require.main === module) void main();
