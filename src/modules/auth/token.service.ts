// src/modules/auth/token.service.ts

import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';

import { DomainException } from '@/common/exceptions/domain.exception';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type {
    AccessTokenPayload,
    RefreshTokenPayload,
    TokenPair,
} from './auth.types';

/*
 * Access and refresh tokens use separate secrets. Payloads carry sub, sid,
 * and type only. Roles are loaded from the database on each request.
 */
@Injectable()
export class TokenService {
    private readonly accessSecret: string;
    private readonly refreshSecret: string;
    private readonly accessExpiresIn: number;
    private readonly refreshExpiresIn: number;

    constructor(
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) {
        this.accessSecret = this.getSecret('JWT_ACCESS_SECRET');

        this.refreshSecret = this.getSecret('JWT_REFRESH_SECRET');

        this.accessExpiresIn = this.configService.getOrThrow<number>(
            'JWT_ACCESS_TTL_SECONDS',
        );

        this.refreshExpiresIn = this.configService.getOrThrow<number>(
            'JWT_REFRESH_TTL_SECONDS',
        );
    }

    /*
     * Issues one access token and one refresh token for the session id.
     */
    async generateTokenPair(
        userId: string,
        sessionId: string,
    ): Promise<TokenPair> {
        const accessPayload: AccessTokenPayload = {
            sub: userId,
            sid: sessionId,
            type: 'access',
        };

        const refreshPayload: RefreshTokenPayload = {
            sub: userId,
            sid: sessionId,
            type: 'refresh',
        };

        const [accessToken, refreshToken] = await Promise.all([
            this.jwtService.signAsync(accessPayload, {
                secret: this.accessSecret,
                algorithm: 'HS256',
                expiresIn: this.accessExpiresIn,
            }),
            this.jwtService.signAsync(refreshPayload, {
                secret: this.refreshSecret,
                jwtid: randomUUID(),
                algorithm: 'HS256',
                expiresIn: this.refreshExpiresIn,
            }),
        ]);

        return {
            accessToken,
            refreshToken,
        };
    }

    async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
        return this.jwtService.verifyAsync<AccessTokenPayload>(token, {
            secret: this.accessSecret,
            algorithms: ['HS256'],
        });
    }

    async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
        return this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
            secret: this.refreshSecret,
            algorithms: ['HS256'],
        });
    }

    /*
     * A short secret is a configuration failure. The response stays generic.
     */
    private getSecret(name: string): string {
        const value = this.configService.getOrThrow<string>(name).trim();

        if (value.length < 32) {
            throw new DomainException(
                'Internal server error',
                HttpStatus.INTERNAL_SERVER_ERROR,
                'CONFIGURATION_INVALID',
            );
        }

        return value;
    }

    getRefreshTokenExpiresAt(token: string): Date {
        const payload = this.jwtService.decode<{ exp: number }>(token);
        return new Date(payload.exp * 1000);
    }
}
