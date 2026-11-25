import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';

import { AuthRateLimitsService } from '@/modules/auth/auth-rate-limits.service';
import { DISCOVERY_RATE_LIMITED_KEY } from '../decorators/discovery-rate-limited.decorator';

@Injectable()
export class DiscoveryRateLimitsGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        private readonly limits: AuthRateLimitsService,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const limited = this.reflector.getAllAndOverride<boolean>(
            DISCOVERY_RATE_LIMITED_KEY,
            [context.getHandler(), context.getClass()],
        );
        if (!limited) return true;
        const request = context.switchToHttp().getRequest<FastifyRequest>();
        await this.limits.consume('discoveryIp', request.ip);
        return true;
    }
}
