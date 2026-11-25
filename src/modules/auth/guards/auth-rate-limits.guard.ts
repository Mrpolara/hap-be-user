import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AuthRateLimitsService } from '../auth-rate-limits.service';

@Injectable()
export class AuthRateLimitsGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        private readonly limits: AuthRateLimitsService,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        if (!this.reflector.get<boolean>('authRateLimited', context.getClass()))
            return true;
        const request = context.switchToHttp().getRequest<FastifyRequest>();
        await this.limits.consume('authIp', request.ip);
        if (this.reflector.get<boolean>('authSendOtp', context.getHandler()))
            await this.limits.consume('sendIp', request.ip);
        return true;
    }
}
