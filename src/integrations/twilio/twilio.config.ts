// src/integrations/twilio/twilio.config.ts

import { registerAs } from '@nestjs/config';

/**
 * Registers Twilio configuration for the application.
 *
 * Twilio credentials and service identifiers are loaded from
 * environment variables through the NestJS configuration system.
 */
export const twilioConfig = registerAs('twilio', () => ({
    /**
     * Twilio Account SID.
     */
    accountSid: process.env.TWILIO_ACCOUNT_SID,

    /**
     * Twilio Verify Service SID used for OTP verification.
     */
    verifyServiceSid: process.env.TWILIO_VERIFY_SERVICE_SID,

    /**
     * Twilio API key used to authenticate the Twilio client.
     */
    apiKey: process.env.TWILIO_API_KEY,

    /**
     * Twilio API secret associated with the API key.
     */
    apiSecret: process.env.TWILIO_API_SECRET,

    /**
     * Twilio Auth Token.
     *
     * Kept in configuration for compatibility with integrations that
     * may require account-token authentication.
     */
    // authToken: process.env.TWILIO_AUTH_TOKEN,

    /**
     * Node environement ("development", "production")
     */
    twilioEnv: process.env.TWILIO_ENV,

    /**
     * Development otp
     *
     * This is static otp for testing purposes only during development
     */
    twilioDevOtp: process.env.TWILIO_DEV_OTP,
}));
