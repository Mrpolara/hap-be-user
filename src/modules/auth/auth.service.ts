// src/modules/auth/auth.service.ts

import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';

import {
    ForbiddenError,
    UnauthorizedError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { TwilioService } from '@/integrations/twilio/twilio.service';
import { UsersService } from '@/modules/users/users.service';

import { SessionRepository } from './session.repository';
import { AuthRateLimitsService } from './auth-rate-limits.service';
import { TokenService } from './token.service';

import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';

import type {
    AuthenticateResult,
    OtpVerificationResult,
    RefreshTokenPayload,
    TokenPair,
} from './auth.types';

/*
 * Phone OTP login, refresh rotation, and logout.
 * OTP delivery is Twilio or the non-production static code. Sessions are rows.
 * A suspended or soft-deleted user is refused before a session is stored.
 */
@Injectable()
export class AuthService {
    constructor(
        private readonly database: DatabaseTransaction,
        private readonly twilioService: TwilioService,
        private readonly usersService: UsersService,
        private readonly sessionRepository: SessionRepository,
        private readonly tokenService: TokenService,
        private readonly rateLimits: AuthRateLimitsService,
    ) {}

    /*
     * Refresh tokens are stored as SHA-256 hashes, not as the presented value.
     */
    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

    /*
     * Accepts only a valid number. The stored identity is E.164.
     */
    private normalizePhone(
        countryCode: string,
        phoneNumber: string,
    ): {
        countryCode: string;
        phoneNumber: string;
        phoneE164: string;
    } {
        const parsed = parsePhoneNumberFromString(
            `${countryCode}${phoneNumber.trim()}`,
        );

        if (!parsed || !parsed.isValid())
            throw new ValidationError('Invalid phone number');

        return {
            countryCode: parsed.countryCallingCode,
            phoneNumber: parsed.nationalNumber,
            phoneE164: parsed.number,
        };
    }

    /*
     * Refuses a suspended or soft-deleted user, then stores the refresh hash
     * in the caller's transaction.
     */
    private async createAuthenticatedSession(
        userId: string,
        db: DrizzleDbOrTx,
    ): Promise<TokenPair & { sessionId: string }> {
        if (await this.usersService.isSuspended(userId, db))
            throw new ForbiddenError('User is suspended');
        const sessionId = randomUUID();

        const tokenPair: TokenPair = await this.tokenService.generateTokenPair(
            userId,
            sessionId,
        );

        const refreshTokenHash = createHash('sha256')
            .update(tokenPair.refreshToken)
            .digest('hex');

        const expiresAt = this.tokenService.getRefreshTokenExpiresAt(
            tokenPair.refreshToken,
        );

        await this.sessionRepository.createSession(
            {
                id: sessionId,
                userId,
                refreshTokenHash,
                expiresAt,
            },
            db,
        );

        return {
            sessionId: sessionId,
            accessToken: tokenPair.accessToken,
            refreshToken: tokenPair.refreshToken,
        };
    }
    /*
     * Revokes the session id from the access token. Other sessions stay.
     */
    async logout(sessionId: string): Promise<void> {
        await this.sessionRepository.revokeSession(sessionId);
    }

    /*
     * Revokes every session for the user, including the caller's.
     */
    async logoutAll(userId: string): Promise<void> {
        await this.sessionRepository.revokeAllUserSessions(userId);
    }

    /*
     * Sends SMS OTP after the phone and IP limits. Channel is SMS only.
     */
    async sendOtp(
        countryCode: string,
        phoneNumber: string,
        channel: 'sms',
    ): Promise<void> {
        const phone = this.normalizePhone(countryCode, phoneNumber);

        await this.rateLimits.consume('sendPhone', phone.phoneE164);
        await this.twilioService.sendVerification(phone.phoneE164, channel);
    }

    /*
     * Verifies OTP, then finds or creates the user and session in one transaction.
     * A soft-deleted phone is the existing user and is refused with 403.
     */
    async verifyOtp(
        countryCode: string,
        phoneNumber: string,
        code: string,
    ): Promise<OtpVerificationResult> {
        const phone = this.normalizePhone(countryCode, phoneNumber);

        await this.rateLimits.consume('verifyPhone', phone.phoneE164);
        const verification = await this.twilioService.verifyCode(
            phone.phoneE164,
            code,
        );

        if (verification.status !== 'approved')
            throw new UnauthorizedError('Invalid or expired OTP');

        return this.database.transaction(async (tx) => {
            const { user, created } =
                await this.usersService.findOrCreateByPhone(phone, tx);

            const { accessToken, refreshToken } =
                await this.createAuthenticatedSession(user.id, tx);

            return {
                isNewUser: created,
                user: await this.usersService.toResponse(user),
                roles: await this.usersService.findRoles(user.id, tx),
                isOnboarded: Boolean(user.firstName),
                accessToken,
                refreshToken,
            };
        });
    }

    /*
     * Rotates the refresh hash. A reused hash revokes the session and is refused.
     * The signing call happens before rotation so a storage failure keeps the
     * current refresh token valid.
     */
    async refresh(refreshToken: string): Promise<AuthenticateResult> {
        let payload: RefreshTokenPayload;

        try {
            payload = await this.tokenService.verifyRefreshToken(refreshToken);
        } catch {
            throw new UnauthorizedError('Invalid refresh token');
        }

        if (payload.type !== 'refresh' || !payload.sub || !payload.sid)
            throw new UnauthorizedError('Invalid refresh token');

        const session = await this.sessionRepository.findActiveById(
            payload.sid,
        );

        if (!session || session.userId !== payload.sub)
            throw new UnauthorizedError('Session is invalid or revoked');

        const user = await this.usersService.findById(payload.sub);

        if (!user) throw new UnauthorizedError('User not found');

        const userResponse = await this.usersService.toResponse(user);
        const currentRefreshTokenHash = this.hashToken(refreshToken);

        const tokenPair = await this.tokenService.generateTokenPair(
            payload.sub,
            payload.sid,
        );

        const newRefreshTokenHash = this.hashToken(tokenPair.refreshToken);

        const rotatedSession = await this.sessionRepository.rotateRefreshToken(
            payload.sid,
            currentRefreshTokenHash,
            newRefreshTokenHash,
            this.tokenService.getRefreshTokenExpiresAt(tokenPair.refreshToken),
        );

        if (!rotatedSession)
            throw new UnauthorizedError('Refresh token has already been used');

        return {
            user: userResponse,
            accessToken: tokenPair.accessToken,
            refreshToken: tokenPair.refreshToken,
        };
    }
}
