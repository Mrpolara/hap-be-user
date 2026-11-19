// src/modules/auth/jwt.strategy.ts

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { UnauthorizedError } from '@/common/exceptions/domain.exception';

import type { AccessTokenPayload, AuthenticatedUser } from './auth.types';
import { SessionRepository } from './session.repository';

/**
 * Passport strategy responsible for validating JWT access tokens.
 *
 * In addition to cryptographically validating the JWT, this strategy
 * verifies that the associated database session is still active.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
    constructor(
        configService: ConfigService,
        private readonly sessionRepository: SessionRepository,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            algorithms: ['HS256'],
            secretOrKey: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        });
    }

    /**
     * Validates the decoded access-token payload and its session.
     *
     * @param payload Decoded JWT access-token payload.
     * @returns Authenticated user context attached to the request.
     * @throws UnauthorizedError When the token payload or session is invalid.
     */
    async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
        if (payload.type !== 'access' || !payload.sub || !payload.sid)
            throw new UnauthorizedError('Invalid access token');

        const session = await this.sessionRepository.findActiveById(
            payload.sid,
        );

        if (!session || session.userId !== payload.sub)
            throw new UnauthorizedError('Session is invalid or revoked');

        return {
            userId: payload.sub,
            sessionId: payload.sid,
            roles: session.roles,
        };
    }
}
