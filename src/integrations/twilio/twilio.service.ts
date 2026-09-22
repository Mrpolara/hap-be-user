// src/integrations/twilio/twilio.service.ts

import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import twilio from 'twilio';

import { twilioConfig } from './twilio.config';
import type { TwilioVerifyChannel } from './twilio.constants';

@Injectable()
export class TwilioService {
    private readonly client: ReturnType<typeof twilio>;

    constructor(
        @Inject(twilioConfig.KEY)
        private readonly config: ConfigType<typeof twilioConfig>,
    ) {
        this.client = twilio(this.config.accountSid, this.config.authToken);
    }

    async sendVerification(phoneE164: string, channel: TwilioVerifyChannel) {
        return this.client.verify.v2
            .services(this.config.verifyServiceSid)
            .verifications.create({
                channel,
                to: phoneE164,
            });
    }

    async verifyCode(phoneE164: string, code: string) {
        return this.client.verify.v2
            .services(this.config.verifyServiceSid)
            .verificationChecks.create({
                to: phoneE164,
                code,
            });
    }
}
