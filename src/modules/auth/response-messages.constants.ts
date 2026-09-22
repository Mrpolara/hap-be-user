// src/modules/auth/response-messages.constants.ts

export const AUTH_RESPONSE_MESSAGES = {
    OTP_SENT: 'OTP sent successfully',
    OTP_VERIFIED: 'OTP verified successfully',
    AUTHENTICATION_SUCCESSFUL: 'Authentication successful',
    TOKEN_REFRESHED_SUCCESSFULLY: 'Token refreshed successfully',
    LOGGED_OUT_SUCCESSFULLY: 'Logged out successfully',
    SESSIONS_RETRIEVED_SUCCESSFULLY: 'Sessions retrieved successfully',
    SESSION_REVOKED_SUCCESSFULLY: 'Session revoked successfully',
    ALL_SESSIONS_REVOKED_SUCCESSFULLY: 'All sessions revoked successfully',
} as const;
