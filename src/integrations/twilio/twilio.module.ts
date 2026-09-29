// src/integrations/twilio/twilio.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import twilio from 'twilio';

import { twilioConfig } from './twilio.config';
import { TWILIO_CLIENT } from './twilio.constants';
import { TwilioService } from './twilio.service';

import type { ConfigType } from '@nestjs/config';
@Module({
    imports: [ConfigModule.forFeature(twilioConfig)],
    providers: [
        {
            provide: TWILIO_CLIENT,
            inject: [twilioConfig.KEY],
            useFactory: (config: ConfigType<typeof twilioConfig>) =>
                twilio(config.apiKey, config.apiSecret, {
                    accountSid: config.accountSid,
                    autoRetry: true,
                    maxRetries: 2,
                }),
        },
        TwilioService,
    ],
    exports: [TwilioService],
})
export class TwilioModule {}
