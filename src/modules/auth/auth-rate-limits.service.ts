import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import { authRateLimits } from '@/database/schema';

const limits = {
    authIp: { count: 60, seconds: 60 },
    sendIp: { count: 10, seconds: 3600 },
    sendPhone: { count: 3, seconds: 900 },
    verifyPhone: { count: 5, seconds: 900 },
    discoveryIp: { count: 60, seconds: 60 },
} as const;

@Injectable()
export class AuthRateLimitsService {
    constructor(
        @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
        private readonly config: ConfigService,
    ) {}

    async consume(scope: keyof typeof limits, identity: string): Promise<void> {
        const limit = limits[scope];
        const key = createHmac(
            'sha256',
            this.config.getOrThrow<string>('AUTH_RATE_LIMIT_SECRET'),
        )
            .update(`${scope}:${identity}`)
            .digest('hex');
        const [counter] = await this.db
            .insert(authRateLimits)
            .values({
                key,
                attempts: 1,
                expiresAt: sql`now() + ${limit.seconds} * interval '1 second'`,
            })
            .onConflictDoUpdate({
                target: authRateLimits.key,
                set: {
                    attempts: sql`CASE WHEN ${authRateLimits.expiresAt} <= now() THEN 1 ELSE LEAST(${authRateLimits.attempts} + 1, ${limit.count + 1}) END`,
                    expiresAt: sql`CASE WHEN ${authRateLimits.expiresAt} <= now() THEN now() + ${limit.seconds} * interval '1 second' ELSE ${authRateLimits.expiresAt} END`,
                },
            })
            .returning();
        // Bound cleanup work; counters contain HMACs, never phones or IP addresses.
        await this.db.execute(sql`DELETE FROM ${authRateLimits} WHERE key IN (
            SELECT key FROM ${authRateLimits} WHERE expires_at <= now() ORDER BY expires_at LIMIT 100
        ) AND expires_at <= now()`);
        if (counter.attempts > limit.count) {
            throw new HttpException(
                {
                    message: 'Too many requests. Please try again later.',
                    retryAfter: Math.max(
                        1,
                        Math.ceil(
                            (counter.expiresAt.getTime() - Date.now()) / 1000,
                        ),
                    ),
                },
                HttpStatus.TOO_MANY_REQUESTS,
            );
        }
    }
}
