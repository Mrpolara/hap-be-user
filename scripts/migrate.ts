// scripts/migrate.ts

// ? INFO: USEFULL TO DEBUG DRIZZLE MIGRATION ISSUE

import 'dotenv/config';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

async function main() {
    console.log('Starting database migration manually....');
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
    });

    const db = drizzle(pool);

    try {
        await migrate(db, {
            migrationsFolder: './drizzle',
        });

        console.log('Migrations completed successfully....');
    } catch (error) {
        console.error('Migration failed:', error);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

void main();
