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

@Injectable()
export class AuthService {
    constructor(
        private readonly firebaseService: FirebaseService,
        private readonly twilioService: TwilioService,
        private readonly usersService: UsersService,
        private readonly sessionRepository: SessionRepository,
        private readonly tokenService: TokenService,
    ) {}

    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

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

    private normalizePhone(
        countryCode: string,
        phoneNumber: string,
    ): {
        countryCode: string;
        phoneNumber: string;
        phoneE164: string;
    } {
        const parsed = parsePhoneNumberFromString(
            `+${countryCode}${phoneNumber.trim()}`,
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

    async logout(sessionId: string): Promise<void> {
        await this.sessionRepository.revokeSession(sessionId);
    }

    async logoutAll(userId: string): Promise<void> {
        await this.sessionRepository.revokeAllUserSessions(userId);
    }

    async sendOtp(
        countryCode: string,
        phoneNumber: string,
        channel: 'sms' | 'whatsapp',
    ): Promise<void> {
        const phone = this.normalizePhone(countryCode, phoneNumber);

        await this.twilioService.sendVerification(phone.phoneE164, channel);
    }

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

        if (verification.status !== 'approved') {
            throw new UnauthorizedException('Invalid or expired OTP');
        }

        const user = await this.usersService.findOrCreateByPhone(phone);

        return this.createAuthenticatedSession(user.id);
    }

    async authenticate(idToken: string): Promise<AuthenticateResult> {
        const firebaseUser = await this.firebaseService.verifyIdToken(idToken);

        const user =
            await this.usersService.findOrCreateByFirebaseIdentity(
                firebaseUser,
            );

        return this.createAuthenticatedSession(user.id);
    }

    async refresh(refreshToken: string): Promise<AuthenticateResult> {
        let payload: RefreshTokenPayload;

        try {
            payload = await this.tokenService.verifyRefreshToken(refreshToken);
        } catch {
            throw new UnauthorizedException('Invalid refresh token');
        }

        if (payload.type !== 'refresh' || !payload.sub || !payload.sid) {
            throw new UnauthorizedException('Invalid refresh token');
        }

        const session = await this.sessionRepository.findActiveById(
            payload.sid,
        );

        if (!session || session.userId !== payload.sub) {
            throw new UnauthorizedException('Session is invalid or revoked');
        }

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

        if (!rotatedSession) {
            throw new UnauthorizedException(
                'Refresh token has already been used',
            );
        }

        const user = await this.usersService.findById(payload.sub);

        if (!user) {
            throw new UnauthorizedException('User not found');
        }

        return {
            user,
            accessToken: tokenPair.accessToken,
            refreshToken: tokenPair.refreshToken,
        };
    }
}
