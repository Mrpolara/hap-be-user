// src/modules/auth/auth.types.ts

import type { ApiResponse } from '@/common/types';
import type { User } from '@/database/types';
import type { AUTH_RESPONSE_MESSAGES } from './response-messages.constants';
import { AuthUserResponseDto } from './dto/auth-user.dto';
import { CustomerUserProfileDto } from '@/modules/customers/dto/customers-profile.dto';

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
 * Contains the public authenticated user information, customer profile,
 * and authentication tokens returned to the client.
 */
export interface OtpVerificationResult {
    /**
     * Authenticated HAP user.
     *
     * Contains only publicly exposed user information.
     */
    user: AuthUserResponseDto;

    /**
     * Authenticated customer's profile.
     */
    customer: CustomerUserProfileDto;

    /**
     * JWT access token used to authenticate API requests.
     */
    accessToken: string;

    /**
     * JWT refresh token used to obtain a new access token.
     */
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
