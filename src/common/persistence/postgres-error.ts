/*
 * Walks a driver error, including DrizzleQueryError.cause, for constraint failures.
 * Unique violations become ConflictError at the call site. Exclusion violations
 * are the bookings_no_overlap and availability-block backstop.
 */

type PostgresErrorNode = {
    code?: unknown;
    constraint?: unknown;
    message?: unknown;
    cause?: unknown;
};

function postgresNodes(error: unknown): PostgresErrorNode[] {
    const seen = new Set<unknown>();
    const nodes: PostgresErrorNode[] = [];
    let current: unknown = error;
    while (current && typeof current === 'object' && !seen.has(current)) {
        seen.add(current);
        const node = current as PostgresErrorNode;
        nodes.push(node);
        current = node.cause;
    }
    return nodes;
}

/*
 * Returns the constraint name when Postgres reports 23505, otherwise undefined.
 * Callers turn that into ConflictError. Other codes stay untouched.
 */
export function postgresUniqueViolation(error: unknown): string | undefined {
    for (const record of postgresNodes(error)) {
        if (record.code !== '23505') continue;
        if (typeof record.constraint === 'string' && record.constraint)
            return record.constraint;
        if (typeof record.message === 'string') {
            const match = /unique constraint "([^"]+)"/.exec(record.message);
            if (match) return match[1];
        }
        return 'unknown';
    }
    return undefined;
}

/*
 * Returns the driver message when Postgres reports check_violation 23514.
 * Trigger eligibility failures use this code. Callers map the known message
 * to ConflictError. Other check failures stay untouched.
 */
export function postgresCheckViolation(error: unknown): string | undefined {
    for (const record of postgresNodes(error)) {
        if (record.code !== '23514') continue;
        return typeof record.message === 'string'
            ? record.message
            : 'check_violation';
    }
    return undefined;
}

/*
 * True when Postgres reports exclusion violation 23P01 on this error or its cause.
 * Drizzle wraps the driver error, so the code is often not on the outer object.
 */
export function postgresExclusionViolation(error: unknown): boolean {
    return postgresNodes(error).some((node) => node.code === '23P01');
}
