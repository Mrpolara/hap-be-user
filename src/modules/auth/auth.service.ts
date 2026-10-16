// src/modules/auth/auth.service.ts

import {
    BadRequestException,
    ForbiddenException,
    Inject,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';

import { TwilioService } from '@/integrations/twilio/twilio.service';
import { UsersService } from '@/modules/users/users.service';

import { SessionRepository } from './session.repository';
import { AuthRateLimitsService } from './auth-rate-limits.service';
import { TokenService } from './token.service';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';

import type {
    AuthenticateResult,
    OtpVerificationResult,
    RefreshTokenPayload,
    TokenPair,
} from './auth.types';

/**
 * Handles authentication flows and authenticated session management.
 *
 * Responsibilities include:
 * - Phone number normalization.
 * - OTP delivery and verification.
 * - Firebase authentication.
 * - JWT token generation and refresh.
 * - Session creation and revocation.
 */
@Injectable()
export class AuthService {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
        private readonly twilioService: TwilioService,
        private readonly usersService: UsersService,
        private readonly sessionRepository: SessionRepository,
        private readonly tokenService: TokenService,
        private readonly rateLimits: AuthRateLimitsService,
    ) {}

    /**
     * Creates a SHA-256 hash of a token.
     *
     * Refresh tokens are stored as hashes rather than plaintext values.
     *
     * @param token Token to hash.
     * @returns SHA-256 hexadecimal hash.
     */
    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

    /**
     * Normalizes and validates a phone number.
     *
     * The returned phone number is available in both national and
     * E.164 formats for use by the application and external providers.
     *
     * @param countryCode International country calling code.
     * @param phoneNumber National phone number.
     * @returns Normalized phone number details.
     * @throws BadRequestException When the phone number is invalid.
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
            throw new BadRequestException('Invalid phone number');

        return {
            countryCode: parsed.countryCallingCode,
            phoneNumber: parsed.nationalNumber,
            phoneE164: parsed.number,
        };
    }

    /**
     * Creates an authenticated session for a user.
     *
     * Generates an access and refresh token pair, hashes the refresh token,
     * and persists the session.
     *
     * When a transaction client is provided, the session is created within
     * that transaction.
     *
     * @param userId User ID for the authenticated session.
     * @param db Database client or transaction client.
     * @returns The session ID and generated token pair.
     */
    private async createAuthenticatedSession(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<TokenPair & { sessionId: string }> {
        if (await this.usersService.isSuspended(userId, db))
            throw new ForbiddenException('User is suspended');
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
    /**
     * Revokes the currently authenticated session.
     *
     * @param sessionId Session ID to revoke.
     */
    async logout(sessionId: string): Promise<void> {
        await this.sessionRepository.revokeSession(sessionId);
    }

    /**
     * Revokes all active sessions belonging to a user.
     *
     * @param userId Internal HAP user ID.
     */
    async logoutAll(userId: string): Promise<void> {
        await this.sessionRepository.revokeAllUserSessions(userId);
    }

    /**
     * Sends a phone verification OTP.
     *
     * @param countryCode International country calling code.
     * @param phoneNumber National phone number.
     * @param channel OTP delivery channel.
     * @throws BadRequestException When the phone number is invalid.
     */
    async sendOtp(
        countryCode: string,
        phoneNumber: string,
        channel: 'sms' | 'whatsapp',
    ): Promise<void> {
        const phone = this.normalizePhone(countryCode, phoneNumber);

        await this.rateLimits.consume('sendPhone', phone.phoneE164);
        await this.twilioService.sendVerification(phone.phoneE164, channel);
    }

    /**
     * Verifies a customer's OTP and establishes an authenticated session.
     *
     * After successful OTP verification, the user and customer profile are
     * created when they do not already exist. User creation, customer profile
     * creation, and session creation are performed within a single database
     * transaction.
     *
     * @param countryCode International dialing country code.
     * @param phoneNumber Mobile number without the country code.
     * @param code One-time password received by the customer.
     * @returns The authenticated user, customer profile, and session tokens.
     * @throws UnauthorizedException When the OTP is invalid or expired.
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
            throw new UnauthorizedException('Invalid or expired OTP');

        return this.db.transaction(async (tx) => {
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

    /**
     * Validates and rotates a refresh token.
     *
     * Refresh-token rotation ensures that the previous refresh token
     * cannot be reused after successful rotation.
     *
     * @param refreshToken Current refresh token.
     * @returns Authenticated user information and new token pair.
     * @throws UnauthorizedException When the token or session is invalid.
     */
    async refresh(refreshToken: string): Promise<AuthenticateResult> {
        let payload: RefreshTokenPayload;

        try {
            payload = await this.tokenService.verifyRefreshToken(refreshToken);
        } catch {
            throw new UnauthorizedException('Invalid refresh token');
        }

        if (payload.type !== 'refresh' || !payload.sub || !payload.sid)
            throw new UnauthorizedException('Invalid refresh token');

        const session = await this.sessionRepository.findActiveById(
            payload.sid,
        );

        if (!session || session.userId !== payload.sub)
            throw new UnauthorizedException('Session is invalid or revoked');

        const user = await this.usersService.findById(payload.sub);

        if (!user) throw new UnauthorizedException('User not found');

        // A storage signing failure must leave the current refresh token valid.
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
            throw new UnauthorizedException(
                'Refresh token has already been used',
            );

        return {
            user: userResponse,
            accessToken: tokenPair.accessToken,
            refreshToken: tokenPair.refreshToken,
        };
    }
}
