/*
 * Expires unpaid booking requests and exits.
 * pending_payment past payment_deadline_at becomes expired.
 * pending_owner_approval older than platform_settings.owner_approval_deadline_minutes
 * becomes expired. hold_expires_at is not read. No payment provider is called.
 * Schedule this command about once a minute outside the API process:
 * npm run expire:booking-holds
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import * as schema from '../src/database/schema';
import { BookingsRepository } from '../src/modules/bookings/bookings.repository';

async function main(): Promise<void> {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
        const repository = new BookingsRepository(
            drizzle({ client: pool, schema }),
        );
        const expired = await repository.expireDue(new Date());
        process.stdout.write(
            `${JSON.stringify({ expired: expired.length })}\n`,
        );
    } catch {
        process.stderr.write('Booking expiry failed\n');
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

void main();
