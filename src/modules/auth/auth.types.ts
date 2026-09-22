// src/modules/auth/auth.types.ts

import type { ApiResponse } from '@/common/types';
import type { AuthProvider, User } from '@/database/types';
import type { AUTH_RESPONSE_MESSAGES } from './response-messages.constants';

export interface AccessTokenPayload {
    sub: string;
    sid: string;
    type: 'access';
}

export interface RefreshTokenPayload {
    sub: string;
    sid: string;
    type: 'refresh';
}

export interface TokenPair {
    accessToken: string;
    refreshToken: string;
}

export interface AuthenticatedUser {
    userId: string;
    sessionId: string;
}

export interface AuthenticateResult {
    user: User;
    accessToken: string;
    refreshToken: string;
}

export interface OtpVerificationResult {
    user: User;
    accessToken: string;
    refreshToken: string;
}

export type AuthApiResponseMessage =
    (typeof AUTH_RESPONSE_MESSAGES)[keyof typeof AUTH_RESPONSE_MESSAGES];

export type AuthApiResponse<TData = unknown> = ApiResponse<
    TData,
    AuthApiResponseMessage
>;

export type { AuthProvider };
