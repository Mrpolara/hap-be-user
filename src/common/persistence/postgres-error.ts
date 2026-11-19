/*
 * Walks a driver error, including Drizzle's cause chain, for a unique violation.
 * Returns the constraint name when Postgres reports 23505, otherwise undefined.
 * Callers turn that into ConflictError. Other codes stay untouched.
 */
export function postgresUniqueViolation(error: unknown): string | undefined {
    const seen = new Set<unknown>();
    let current: unknown = error;
    while (current && typeof current === 'object' && !seen.has(current)) {
        seen.add(current);
        const record = current as {
            code?: unknown;
            constraint?: unknown;
            message?: unknown;
            cause?: unknown;
        };
        if (record.code === '23505') {
            if (typeof record.constraint === 'string' && record.constraint)
                return record.constraint;
            if (typeof record.message === 'string') {
                const match = /unique constraint "([^"]+)"/.exec(
                    record.message,
                );
                if (match) return match[1];
            }
            return 'unknown';
        }
        current = record.cause;
    }
    return undefined;
}
