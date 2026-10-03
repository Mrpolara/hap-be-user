// src/modules/auth/auth.service.ts

import {
    BadRequestException,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';

import { FirebaseService } from '@/integrations/firebase/firebase.service';
import { TwilioService } from '@/integrations/twilio/twilio.service';
import { UsersService } from '@/modules/users/users.service';

import { SessionRepository } from './session.repository';
import { TokenService } from './token.service';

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
        private readonly firebaseService: FirebaseService,
        private readonly twilioService: TwilioService,
        private readonly usersService: UsersService,
        private readonly sessionRepository: SessionRepository,
        private readonly tokenService: TokenService,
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

        if (!parsed || !parsed.isValid()) {
            throw new BadRequestException('Invalid phone number');
        }

        return {
            countryCode: parsed.countryCallingCode,
            phoneNumber: parsed.nationalNumber,
            phoneE164: parsed.number,
        };
    }

    /**
     * Creates an authenticated session and generates its token pair.
     *
     * @param userId Internal HAP user ID.
     * @returns Authenticated user information and token pair.
     * @throws UnauthorizedException When the user cannot be found.
     */
    private async createAuthenticatedSession(
        userId: string,
    ): Promise<AuthenticateResult | OtpVerificationResult> {
        const sessionId = randomUUID();

        const tokenPair: TokenPair = await this.tokenService.generateTokenPair(
            userId,
            sessionId,
        );

        const refreshTokenHash = this.hashToken(tokenPair.refreshToken);

        // 30 days
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

        await this.sessionRepository.createSession({
            id: sessionId,
            userId,
            refreshTokenHash,
            expiresAt,
        });

        const user = await this.usersService.findById(userId);

        if (!user) {
            throw new UnauthorizedException('User not found');
        }

        return {
            user,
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

        await this.twilioService.sendVerification(phone.phoneE164, channel);
    }

    /**
     * Verifies a phone OTP and creates an authenticated session.
     *
     * @param countryCode International country calling code.
     * @param phoneNumber National phone number.
     * @param code OTP verification code.
     * @returns Authenticated user information and token pair.
     * @throws BadRequestException When the phone number is invalid.
     * @throws UnauthorizedException When the OTP is invalid or expired.
     */
    async verifyOtp(
        countryCode: string,
        phoneNumber: string,
        code: string,
    ): Promise<OtpVerificationResult> {
        const phone = this.normalizePhone(countryCode, phoneNumber);

        const verification = await this.twilioService.verifyCode(
            phone.phoneE164,
            code,
        );

        if (verification.status !== 'approved')
            throw new UnauthorizedException('Invalid or expired OTP');

        const user = await this.usersService.findOrCreateByPhone(phone);

        return this.createAuthenticatedSession(user.id);
    }

    /**
     * Authenticates a user using a Firebase ID token.
     *
     * Firebase is used to verify the external identity. The verified
     * Firebase email is then used to locate the corresponding HAP user.
     * HAP creates and manages its own authenticated session and JWTs.
     *
     * @param idToken Firebase-issued ID token.
     * @returns Authenticated user information and token pair.
     * @throws UnauthorizedException When Firebase authentication fails
     * or no HAP user exists for the verified email address.
     */
    async authenticate(idToken: string): Promise<AuthenticateResult> {
        const firebaseUser = await this.firebaseService.verifyIdToken(idToken);

        if (!firebaseUser.email)
            throw new UnauthorizedException(
                'Firebase account does not have a verified email address',
            );

        const user = await this.usersService.findByEmail(firebaseUser.email);

        if (!user)
            throw new UnauthorizedException(
                'Please first registered with us via phone number',
            );

        return this.createAuthenticatedSession(user.id);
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
        );

        if (!rotatedSession)
            throw new UnauthorizedException(
                'Refresh token has already been used',
            );

        const user = await this.usersService.findById(payload.sub);

        if (!user) throw new UnauthorizedException('User not found');

        return {
            user,
            accessToken: tokenPair.accessToken,
            refreshToken: tokenPair.refreshToken,
        };
    }
}
