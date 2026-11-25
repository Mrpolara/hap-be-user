import { Pool } from 'pg';

const phone = process.env.SEED_ADMIN_PHONE_E164;
const role = process.env.SEED_ADMIN_ROLE;

if (!phone || !['platform_admin', 'sub_admin'].includes(role ?? '')) {
    throw new Error(
        'SEED_ADMIN_PHONE_E164 and SEED_ADMIN_ROLE (platform_admin or sub_admin) are required',
    );
}

async function main() {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
        await pool.query('BEGIN');
        const user = await pool.query<{ id: string }>(
            `SELECT id FROM users
             WHERE phone_e164 = $1 AND phone_verified_at IS NOT NULL
               AND status = 'active' AND deleted_at IS NULL
             FOR UPDATE`,
            [phone],
        );
        if (!user.rows[0]) throw new Error('Active verified user not found');
        await pool.query(
            `INSERT INTO user_roles (user_id, role)
             VALUES ($1, $2)
             ON CONFLICT (user_id, role) DO UPDATE SET revoked_at = NULL`,
            [user.rows[0].id, role],
        );
        await pool.query('COMMIT');
    } catch (error) {
        await pool.query('ROLLBACK');
        throw error;
    } finally {
        await pool.end();
    }
}

void main();
