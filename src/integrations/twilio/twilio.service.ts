// src/integrations/twilio/twilio.service.ts

import {
    HttpException,
    HttpStatus,
    Inject,
    Injectable,
    InternalServerErrorException,
    UnauthorizedException,
} from '@nestjs/common';
import twilio from 'twilio';

import { TWILIO_CLIENT, TwilioVerifyChannel } from './twilio.constants';
import { twilioConfig } from './twilio.config';
import { TwilioVerificationResult } from './twilio.types';

import type { ConfigType } from '@nestjs/config';

/**
 * Provides Twilio Verify operations for phone verification.
 *
 * Handles sending OTP verification requests and verifying submitted
 * verification codes through the configured Twilio Verify service.
 */
@Injectable()
export class TwilioService {
    constructor(
        @Inject(TWILIO_CLIENT)
        private readonly client: ReturnType<typeof twilio>,

        @Inject(twilioConfig.KEY)
        private readonly config: ConfigType<typeof twilioConfig>,
    ) {}

    /**
     * Sends a verification code to a phone number.
     *
     * @param phoneE164 Phone number in E.164 format.
     * @param channel Twilio Verify channel used to deliver the code.
     * @returns Twilio verification request details.
     * @throws Error When the Twilio Verify Service SID is not configured.
     * @throws HttpException When Twilio rate-limits the request.
     * @throws InternalServerErrorException When Twilio verification fails unexpectedly.
     */
    async sendVerification(
        phoneE164: string,
        channel: TwilioVerifyChannel,
    ): Promise<TwilioVerificationResult> {
        if (!this.config.verifyServiceSid)
            throw new Error('Twilio environment variable not found');

        if (this.config.twilioEnv === 'development')
            return {
                sid: '',
                status: '',
            };

        try {
            const verification = await this.client.verify.v2
                .services(this.config.verifyServiceSid)
                .verifications.create({
                    channel,
                    to: phoneE164,
                });

            return {
                sid: verification.sid,
                status: verification.status,
            };
        } catch (error: unknown) {
            if (
                typeof error === 'object' &&
                error !== null &&
                'status' in error &&
                error.status === 429
            )
                throw new HttpException(
                    'Too many OTP requests. Please try again after some time.',
                    HttpStatus.TOO_MANY_REQUESTS,
                );

            throw new InternalServerErrorException('Unable to send OTP', {
                cause: error,
            });
        }
    }

    /**
     * Verifies a submitted verification code for a phone number.
     *
     * @param phoneE164 Phone number in E.164 format.
     * @param code Verification code submitted by the user.
     * @returns Twilio verification result.
     * @throws Error When the Twilio Verify Service SID is not configured.
     * @throws UnauthorizedException When the OTP is invalid or expired.
     * @throws HttpException When the maximum OTP verification attempts are reached.
     * @throws InternalServerErrorException When Twilio verification fails unexpectedly.
     */
    async verifyCode(
        phoneE164: string,
        code: string,
    ): Promise<TwilioVerificationResult> {
        if (!this.config.verifyServiceSid)
            throw new Error('Twilio environment variable not found');

        if (
            this.config.twilioEnv === 'development' &&
            code === this.config.twilioDevOtp
        )
            return { sid: '', status: 'approved' };

        try {
            const verification = await this.client.verify.v2
                .services(this.config.verifyServiceSid)
                .verificationChecks.create({
                    to: phoneE164,
                    code,
                });

            return {
                sid: verification.sid,
                status: verification.status,
            };
        } catch (error: unknown) {
            if (
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 20404
            )
                throw new UnauthorizedException('Invalid or expired OTP');

            if (
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 60202
            )
                throw new HttpException(
                    'Too many OTP verification attempts. Please try again later.',
                    HttpStatus.TOO_MANY_REQUESTS,
                );

            if (
                typeof error === 'object' &&
                error !== null &&
                'status' in error &&
                error.status === 429
            )
                throw new HttpException(
                    'Too many OTP verification requests. Please try again later.',
                    HttpStatus.TOO_MANY_REQUESTS,
                );

            throw new InternalServerErrorException('Unable to verify OTP', {
                cause: error,
            });
        }
    }
}
