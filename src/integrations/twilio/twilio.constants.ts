// src/integrations/twilio/twilio.constants.ts

export const TWILIO_CLIENT = Symbol('TWILIO_CLIENT');

export const TWILIO_VERIFY_CHANNEL = {
    SMS: 'sms',
    WHATSAPP: 'whatsapp',
} as const;

export type TwilioVerifyChannel =
    (typeof TWILIO_VERIFY_CHANNEL)[keyof typeof TWILIO_VERIFY_CHANNEL];
