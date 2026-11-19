// src/integrations/twilio/twilio.service.ts

import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import twilio from 'twilio';
import { timingSafeEqual } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import {
    IntegrationFailureException,
    IntegrationNotConfiguredException,
    RateLimitError,
    UnauthorizedError,
} from '@/common/exceptions/domain.exception';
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
export class TwilioService implements OnModuleInit {
    constructor(
        @Inject(TWILIO_CLIENT)
        private readonly client: ReturnType<typeof twilio>,

        @Inject(twilioConfig.KEY)
        private readonly config: ConfigType<typeof twilioConfig>,
        private readonly configService: ConfigService,
        @InjectPinoLogger(TwilioService.name)
        private readonly logger: PinoLogger,
    ) {}

    onModuleInit(): void {
        if (this.configService.getOrThrow<boolean>('STATIC_OTP_ENABLED')) {
            this.logger.warn('Static OTP mode is ON. Never use in production.');
        }
    }

    /**
     * Sends a verification code to a phone number.
     *
     * @param phoneE164 Phone number in E.164 format.
     * @param channel Twilio Verify channel used to deliver the code.
     * @returns Twilio verification request details.
     * @throws Error When the Twilio Verify Service SID is not configured.
     * @throws RateLimitError When Twilio rate-limits the request.
     * @throws IntegrationFailureException When Twilio verification fails unexpectedly.
     */
    async sendVerification(
        phoneE164: string,
        channel: TwilioVerifyChannel,
    ): Promise<TwilioVerificationResult> {
        if (!this.config.verifyServiceSid)
            throw new IntegrationNotConfiguredException();

        if (this.configService.getOrThrow<boolean>('STATIC_OTP_ENABLED'))
            return {
                sid: '',
                status: 'pending',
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
                throw new RateLimitError(
                    'Too many OTP requests. Please try again after some time.',
                );

            throw new IntegrationFailureException('Unable to send OTP', error);
        }
    }

    /**
     * Verifies a submitted verification code for a phone number.
     *
     * @param phoneE164 Phone number in E.164 format.
     * @param code Verification code submitted by the user.
     * @returns Twilio verification result.
     * @throws Error When the Twilio Verify Service SID is not configured.
     * @throws UnauthorizedError When the OTP is invalid or expired.
     * @throws RateLimitError When the maximum OTP verification attempts are reached.
     * @throws IntegrationFailureException When Twilio verification fails unexpectedly.
     */
    async verifyCode(
        phoneE164: string,
        code: string,
    ): Promise<TwilioVerificationResult> {
        if (!this.config.verifyServiceSid)
            throw new IntegrationNotConfiguredException();

        if (this.configService.getOrThrow<boolean>('STATIC_OTP_ENABLED')) {
            const digits = phoneE164.replace(/^\+/, '');
            const expected = Buffer.from(digits.slice(-6));
            const submitted = Buffer.from(code);
            if (
                !/^\+[1-9]\d{5,14}$/.test(phoneE164) ||
                !/^\d{6}$/.test(code) ||
                submitted.length !== expected.length ||
                !timingSafeEqual(submitted, expected)
            ) {
                throw new UnauthorizedError('Invalid or expired OTP');
            }
            return { sid: '', status: 'approved' };
        }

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
                throw new UnauthorizedError('Invalid or expired OTP');

            if (
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 60202
            )
                throw new RateLimitError(
                    'Too many OTP verification attempts. Please try again later.',
                );

            if (
                typeof error === 'object' &&
                error !== null &&
                'status' in error &&
                error.status === 429
            )
                throw new RateLimitError(
                    'Too many OTP verification requests. Please try again later.',
                );

            throw new IntegrationFailureException(
                'Unable to verify OTP',
                error,
            );
        }
    }
}
