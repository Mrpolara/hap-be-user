import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';

import { RateLimitError } from '@/common/exceptions/domain.exception';

import { AuthRateLimitsRepository } from './auth-rate-limits.repository';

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
        private readonly counters: AuthRateLimitsRepository,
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
        const counter = await this.counters.recordAttempt(
            key,
            limit.count,
            limit.seconds,
        );
        if (counter.attempts > limit.count) {
            throw new RateLimitError(
                'Too many requests. Please try again later.',
                Math.max(
                    1,
                    Math.ceil(
                        (counter.expiresAt.getTime() - Date.now()) / 1000,
                    ),
                ),
            );
        }
    }
}
