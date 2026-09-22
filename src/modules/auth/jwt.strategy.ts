// src/modules/auth/jwt.strategy.ts

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import type { AccessTokenPayload, AuthenticatedUser } from './auth.types';
import { SessionRepository } from './session.repository';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
    constructor(
        configService: ConfigService,
        private readonly sessionRepository: SessionRepository,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        });
    }

    async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
        if (payload.type !== 'access' || !payload.sub || !payload.sid) {
            throw new UnauthorizedException('Invalid access token');
        }

        const session = await this.sessionRepository.findActiveById(
            payload.sid,
        );

        if (!session || session.userId !== payload.sub) {
            throw new UnauthorizedException('Session is invalid or revoked');
        }

        return {
            userId: payload.sub,
            sessionId: payload.sid,
        };
    }
}
