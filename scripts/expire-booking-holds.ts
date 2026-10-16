import { Pool } from 'pg';

async function main() {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
        const result = await pool.query(
            `UPDATE bookings SET status = 'expired', updated_at = now()
             WHERE status = 'pending_payment' AND hold_expires_at <= now()`,
        );
        process.stdout.write(
            JSON.stringify({ expiredBookingHolds: result.rowCount ?? 0 }) +
                '\n',
        );
    } finally {
        await pool.end();
    }
}

void main();
