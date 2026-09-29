// src/integrations/twilio/twilio.config.ts

import { registerAs } from '@nestjs/config';

export const twilioConfig = registerAs('twilio', () => ({
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    verifyServiceSid: process.env.TWILIO_VERIFY_SERVICE_SID,
    apiKey: process.env.TWILIO_API_KEY,
    apiSecret: process.env.TWILIO_API_SECRET,
    authToken: process.env.TWILIO_AUTH_TOKEN,
}));
