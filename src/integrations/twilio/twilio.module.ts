// src/integrations/twilio/twilio.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import twilio from 'twilio';

import { twilioConfig } from './twilio.config';
import { TWILIO_CLIENT } from './twilio.constants';
import { TwilioService } from './twilio.service';

import type { ConfigType } from '@nestjs/config';

/**
 * Provides Twilio integration for the application.
 *
 * Initializes the Twilio client using the configured API credentials
 * and exposes Twilio operations through TwilioService.
 */
@Module({
    imports: [ConfigModule.forFeature(twilioConfig)],
    providers: [
        {
            /**
             * Creates the configured Twilio client.
             *
             * Automatic retry is enabled for transient requests with
             * a maximum of two retry attempts.
             */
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
