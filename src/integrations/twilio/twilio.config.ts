// src/integrations/twilio/twilio.config.ts

import { registerAs } from '@nestjs/config';

export const twilioConfig = registerAs('twilio', () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

    if (!accountSid || !authToken || !verifyServiceSid)
        throw new Error('Required Twilio environment variables are missing');

    return {
        accountSid,
        authToken,
        verifyServiceSid,
    };
});
