import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import { authRateLimits } from '@/database/schema';

@Injectable()
export class AuthRateLimitsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async recordAttempt(
        key: string,
        count: number,
        seconds: number,
    ): Promise<{ attempts: number; expiresAt: Date }> {
        const [counter] = await this.db
            .insert(authRateLimits)
            .values({
                key,
                attempts: 1,
                expiresAt: sql`now() + ${seconds} * interval '1 second'`,
            })
            .onConflictDoUpdate({
                target: authRateLimits.key,
                set: {
                    attempts: sql`CASE WHEN ${authRateLimits.expiresAt} <= now() THEN 1 ELSE LEAST(${authRateLimits.attempts} + 1, ${count + 1}) END`,
                    expiresAt: sql`CASE WHEN ${authRateLimits.expiresAt} <= now() THEN now() + ${seconds} * interval '1 second' ELSE ${authRateLimits.expiresAt} END`,
                },
            })
            .returning();
        await this.db.execute(sql`DELETE FROM ${authRateLimits} WHERE key IN (
            SELECT key FROM ${authRateLimits} WHERE expires_at <= now() ORDER BY expires_at LIMIT 100
        ) AND expires_at <= now()`);
        return counter;
    }
}
