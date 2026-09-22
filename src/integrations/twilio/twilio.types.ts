// src/integrations/twilio/twilio.types.ts

export type TwilioVerificationStatus =
    'pending' | 'approved' | 'canceled' | 'max_attempts_reached' | 'deleted';

export interface TwilioVerificationResult {
    status: TwilioVerificationStatus;
}
