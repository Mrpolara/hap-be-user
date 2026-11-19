// src/modules/auth/jwt.strategy.ts

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { UnauthorizedError } from '@/common/exceptions/domain.exception';

import type { AccessTokenPayload, AuthenticatedUser } from './auth.types';
import { SessionRepository } from './session.repository';

/*
 * Validates the access JWT, then loads the session and roles from the database.
 * Role claims are not part of the token. A revoked role, revoked session, or
 * soft-deleted user fails this request.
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

    /*
     * sub and sid must match an active session. roles are the unrevoked
     * user_roles rows joined for that session.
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
