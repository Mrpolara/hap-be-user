/*
 * Prints the Phase 1 erasure evaluation and exits.
 * The retention years and confirmation flag are read from platform_settings.
 * This process does not delete rows or storage objects.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import * as schema from '../src/database/schema';
import { summarizeErasure } from '../src/modules/users/account-retention';
import { AccountRetentionRepository } from '../src/modules/users/account-retention.repository';

async function main(): Promise<void> {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
        const repository = new AccountRetentionRepository(
            drizzle({ client: pool, schema }),
        );
        const report = summarizeErasure(
            await repository.loadPolicy(),
            await repository.listRetentionFacts(),
            new Date(),
        );
        process.stdout.write(`${JSON.stringify(report)}\n`);
    } catch {
        process.stderr.write('Account erasure stub failed\n');
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

void main();
