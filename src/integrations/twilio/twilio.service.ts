// src/integrations/twilio/twilio.service.ts

import { Inject, Injectable } from '@nestjs/common';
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
     */
    async sendVerification(
        phoneE164: string,
        channel: TwilioVerifyChannel,
    ): Promise<TwilioVerificationResult> {
        if (!this.config.verifyServiceSid)
            throw new Error('Twilio environment variable not found');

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
    }

    /**
     * Verifies a submitted verification code for a phone number.
     *
     * @param phoneE164 Phone number in E.164 format.
     * @param code Verification code submitted by the user.
     * @returns Twilio verification result.
     * @throws Error When the Twilio Verify Service SID is not configured.
     */
    async verifyCode(
        phoneE164: string,
        code: string,
    ): Promise<TwilioVerificationResult> {
        if (!this.config.verifyServiceSid)
            throw new Error('Twilio environment variable not found');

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
    }
}
