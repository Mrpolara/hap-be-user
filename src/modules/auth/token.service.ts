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

/**
 * Handles JWT access-token and refresh-token generation and validation.
 *
 * Access and refresh tokens use separate secrets and expiration
 * configurations to provide independent token lifecycles.
 */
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

    /**
     * Generates a new access-token and refresh-token pair.
     *
     * Both tokens contain the user ID and authentication session ID,
     * while each token is identified by its own token type.
     *
     * @param userId Internal HAP user ID.
     * @param sessionId Authentication session ID.
     * @returns Newly generated access and refresh tokens.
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

    /**
     * Verifies an access token using the access-token secret.
     *
     * @param token JWT access token.
     * @returns Decoded access-token payload.
     * @throws JsonWebTokenError When the token is invalid or expired.
     */
    async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
        return this.jwtService.verifyAsync<AccessTokenPayload>(token, {
            secret: this.accessSecret,
        });
    }

    /**
     * Verifies a refresh token using the refresh-token secret.
     *
     * @param token JWT refresh token.
     * @returns Decoded refresh-token payload.
     * @throws JsonWebTokenError When the token is invalid or expired.
     */
    async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
        return this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
            secret: this.refreshSecret,
        });
    }

    /**
     * Reads and validates a JWT secret from configuration.
     *
     * A minimum length of 32 characters is required for the secret.
     *
     * @param name Environment/configuration key containing the secret.
     * @returns Validated JWT secret.
     * @throws Error When the secret is missing or too short.
     */
    private getSecret(name: string): string {
        const value = this.configService.getOrThrow<string>(name).trim();

        if (value.length < 32) {
            throw new Error(`${name} must be at least 32 characters`);
        }

        return value;
    }

    /**
     * Reads and validates a JWT expiration value from configuration.
     *
     * Supported units are seconds, minutes, hours, days, weeks, and years.
     *
     * @param name Environment/configuration key containing the expiration.
     * @returns Validated JWT expiration value.
     * @throws Error When the expiration format is invalid.
     */
    private getExpiresIn(name: string): JwtExpiresIn {
        const value = this.configService.getOrThrow<string>(name).trim();

        if (!/^\d+(s|m|h|d|w|y)$/.test(value)) {
            throw new Error(`${name} must use a format like 15m, 1h, or 30d`);
        }

        return value as JwtExpiresIn;
    }
}
