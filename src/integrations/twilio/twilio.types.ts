// src/integrations/twilio/twilio.types.ts

/**
 * Possible verification statuses returned by Twilio Verify.
 */
export type TwilioVerificationStatus =
    | 'pending'
    | 'approved'
    | 'canceled'
    | 'max_attempts_reached'
    | 'deleted'
    | 'failed'
    | 'expired';

/**
 * Represents the relevant result returned by a Twilio verification
 * or verification-check operation.
 */
export interface TwilioVerificationResult {
    /**
     * Unique Twilio verification identifier.
     */
    sid: string;

    /**
     * Current verification status.
     */
    status: string;
}
