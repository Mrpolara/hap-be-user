import type { PoolClient } from 'pg';

/*
 * The migration role owns new tables. The runtime role in DATABASE_URL is
 * the one the API and schema:check use, so it needs DML and no DDL.
 * Grants run on the migration connection after Drizzle applies SQL.
 */

export function runtimeRoleFromDatabaseUrl(
    databaseUrl: string | undefined,
): string | undefined {
    if (!databaseUrl) return undefined;
    let username: string;
    try {
        username = new URL(databaseUrl).username;
    } catch {
        throw new Error('DATABASE_URL is not a valid connection string');
    }
    if (!username) return undefined;
    username = decodeURIComponent(username);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(username)) {
        throw new Error('DATABASE_URL role name is not a safe SQL identifier');
    }
    return username;
}

export async function grantRuntimePrivileges(
    client: PoolClient,
    role: string,
): Promise<void> {
    const current = await client.query<{ current_user: string }>(
        'SELECT current_user',
    );
    if (current.rows[0]?.current_user === role) return;

    const exists = await client.query(
        'SELECT 1 FROM pg_roles WHERE rolname = $1',
        [role],
    );
    if (!exists.rowCount) {
        throw new Error(
            `Runtime role ${role} does not exist. Create it before migrate grants table access.`,
        );
    }

    const quoted = await client.query<{ ident: string }>(
        'SELECT quote_ident($1) AS ident',
        [role],
    );
    const ident = quoted.rows[0]?.ident;
    if (!ident) {
        throw new Error(`Could not quote runtime role ${role}`);
    }

    await client.query(`GRANT USAGE ON SCHEMA public TO ${ident}`);
    await client.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ident}`,
    );
    await client.query(
        `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ident}`,
    );
    await client.query(
        `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${ident}`,
    );
    await client.query(
        `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${ident}`,
    );
}
