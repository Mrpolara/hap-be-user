// src/integrations/twilio/twilio.service.ts

import { Inject, Injectable } from '@nestjs/common';
import twilio from 'twilio';

import { TWILIO_CLIENT } from './twilio.constants';
import { TwilioVerificationResult } from './twilio.types';
import { twilioConfig } from './twilio.config';

import type { ConfigType } from '@nestjs/config';
import type { TwilioVerifyChannel } from './twilio.constants';

@Injectable()
export class TwilioService {
    constructor(
        @Inject(TWILIO_CLIENT)
        private readonly client: ReturnType<typeof twilio>,

        @Inject(twilioConfig.KEY)
        private readonly config: ConfigType<typeof twilioConfig>,
    ) {}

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
