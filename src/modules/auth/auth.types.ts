// src/modules/auth/auth.types.ts

import type { ApiResponse } from '@/common/types';
import type { AuthProvider, User } from '@/database/types';
import type { AUTH_RESPONSE_MESSAGES } from './response-messages.constants';

/**
 * JWT payload used for access tokens.
 */
export interface AccessTokenPayload {
    /** Internal HAP user ID. */
    sub: string;

    /** Database session ID associated with the token. */
    sid: string;

    /** Identifies this token as an access token. */
    type: 'access';
}

/**
 * JWT payload used for refresh tokens.
 */
export interface RefreshTokenPayload {
    /** Internal HAP user ID. */
    sub: string;

    /** Database session ID associated with the token. */
    sid: string;

    /** Identifies this token as a refresh token. */
    type: 'refresh';
}

/**
 * Pair of tokens issued after successful authentication.
 */
export interface TokenPair {
    /** Short-lived JWT access token. */
    accessToken: string;

    /** Long-lived JWT refresh token. */
    refreshToken: string;
}

/**
 * Minimal authenticated-user context attached to an HTTP request
 * after successful JWT validation.
 */
export interface AuthenticatedUser {
    /** Internal HAP user ID. */
    userId: string;

    /** Active authentication session ID. */
    sessionId: string;
}

/**
 * Result returned after successful authentication.
 */
export interface AuthenticateResult {
    /** Authenticated HAP user. */
    user: User;

    /** JWT access token. */
    accessToken: string;

    /** JWT refresh token. */
    refreshToken: string;
}

/**
 * Result returned after successful OTP verification.
 *
 * This currently has the same structure as AuthenticateResult,
 * but remains a separate type to keep the authentication flows
 * independently extensible.
 */
export interface OtpVerificationResult {
    /** Authenticated HAP user. */
    user: User;

    /** JWT access token. */
    accessToken: string;

    /** JWT refresh token. */
    refreshToken: string;
}

/**
 * Allowed response messages for the Auth module.
 */
export type AuthApiResponseMessage =
    (typeof AUTH_RESPONSE_MESSAGES)[keyof typeof AUTH_RESPONSE_MESSAGES];

/**
 * Standard API response type used by Auth endpoints.
 */
export type AuthApiResponse<TData = unknown> = ApiResponse<
    TData,
    AuthApiResponseMessage
>;

export type { AuthProvider };
