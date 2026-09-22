// src/modules/auth/token.service.ts

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type {
    AccessTokenPayload,
    RefreshTokenPayload,
    TokenPair,
} from './auth.types';

type JwtExpiresIn = NonNullable<
    Parameters<JwtService['signAsync']>[1]
>['expiresIn'];

@Injectable()
export class TokenService {
    private readonly accessSecret: string;
    private readonly refreshSecret: string;
    private readonly accessExpiresIn: JwtExpiresIn;
    private readonly refreshExpiresIn: JwtExpiresIn;

    constructor(
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) {
        this.accessSecret = this.getSecret('JWT_ACCESS_SECRET');

        this.refreshSecret = this.getSecret('JWT_REFRESH_SECRET');

        this.accessExpiresIn = this.getExpiresIn('JWT_ACCESS_EXPIRES_IN');

        this.refreshExpiresIn = this.getExpiresIn('JWT_REFRESH_EXPIRES_IN');
    }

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
                expiresIn: this.accessExpiresIn,
            }),
            this.jwtService.signAsync(refreshPayload, {
                secret: this.refreshSecret,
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
        });
    }

    async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
        return this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
            secret: this.refreshSecret,
        });
    }

    private getSecret(name: string): string {
        const value = this.configService.getOrThrow<string>(name).trim();

        if (value.length < 32) {
            throw new Error(`${name} must be at least 32 characters`);
        }

        return value;
    }

    private getExpiresIn(name: string): JwtExpiresIn {
        const value = this.configService.getOrThrow<string>(name).trim();

        if (!/^\d+(s|m|h|d|w|y)$/.test(value)) {
            throw new Error(`${name} must use a format like 15m, 1h, or 30d`);
        }

        return value as JwtExpiresIn;
    }
}
