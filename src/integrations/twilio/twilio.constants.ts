// src/integrations/twilio/twilio.constants.ts

/**
 * Dependency injection token used to provide the Twilio client.
 */
export const TWILIO_CLIENT = Symbol('TWILIO_CLIENT');

/**
 * Supported Twilio Verify channels.
 */
export const TWILIO_VERIFY_CHANNEL = {
    /** SMS-based verification. */
    SMS: 'sms',

    /** WhatsApp-based verification. */
    WHATSAPP: 'whatsapp',
} as const;

/**
 * Supported Twilio Verify channel values.
 */
export type TwilioVerifyChannel =
    (typeof TWILIO_VERIFY_CHANNEL)[keyof typeof TWILIO_VERIFY_CHANNEL];
