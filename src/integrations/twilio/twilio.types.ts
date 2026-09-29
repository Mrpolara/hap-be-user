// src/integrations/twilio/twilio.types.ts

export type TwilioVerificationStatus =
    | 'pending'
    | 'approved'
    | 'canceled'
    | 'max_attempts_reached'
    | 'deleted'
    | 'failed'
    | 'expired';

export interface TwilioVerificationResult {
    sid: string;
    status: string;
}
