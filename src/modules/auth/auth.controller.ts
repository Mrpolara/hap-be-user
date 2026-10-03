// src/modules/auth/auth.controller.ts

import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Post,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBadRequestResponse,
    ApiBearerAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
    ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';

import { AUTH_RESPONSE_MESSAGES } from './response-messages.constants';
import { AuthService } from './auth.service';

import { AuthenticateDto } from './dto/request/authenticate.request.dto';
import { RefreshTokenDto } from './dto/request/refresh-token.request.dto';
import { SendOtpDto } from './dto/request/send-otp.request.dto';
import { VerifyOtpDto } from './dto/request/verify-otp.request.dto';

import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { AuthenticateResponseDto } from './dto/response/authenticate.response.dto';
import { LogoutAllResponseDto } from './dto/response/logout-all.response.dto';
import { LogoutResponseDto } from './dto/response/logout.response.dto';
import { RefreshTokenResponseDto } from './dto/response/refresh-token.response.dto';
import { SendOtpResponseDto } from './dto/response/send-otp.response.dto';
import { VerifyOtpResponseDto } from './dto/response/verify-otp.response.dto';

import type {
    AuthApiResponse,
    AuthenticatedUser,
    AuthenticateResult,
    OtpVerificationResult,
} from './auth.types';

/**
 * Handles authentication and session management endpoints.
 *
 * Supported authentication flows:
 * - Phone OTP authentication through SMS or WhatsApp.
 * - Firebase-based authentication.
 * - Access-token refresh.
 * - Current-session logout.
 * - Logout from all active sessions.
 */
@ApiTags('Auth')
@Controller({
    path: 'auth',
    version: '1',
})
export class AuthController {
    constructor(private readonly authService: AuthService) {}

    /**
     * Sends an OTP to the user's phone number.
     *
     * @param body OTP delivery details including phone number and channel.
     * @returns Successful response with no data.
     */
    @Post('send-otp')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Send OTP',
        description:
            'Sends a verification OTP to the provided phone number through SMS or WhatsApp.',
    })
    @ApiOkResponse({
        description: AUTH_RESPONSE_MESSAGES.OTP_SENT,
        type: SendOtpResponseDto,
    })
    @ApiBadRequestResponse({
        description: 'Invalid phone number or request data.',
    })
    async sendOtp(@Body() body: SendOtpDto): Promise<AuthApiResponse<null>> {
        await this.authService.sendOtp(
            body.countryCode,
            body.phoneNumber,
            body.channel,
        );

        return {
            success: true,
            message: AUTH_RESPONSE_MESSAGES.OTP_SENT,
            data: null,
        };
    }

    /**
     * Verifies a phone OTP and creates an authenticated session.
     *
     * @param body Phone number and OTP verification details.
     * @returns Authenticated user information and token pair.
     */
    @Post('verify-otp')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Verify OTP',
        description:
            'Verifies the OTP and creates a new authenticated session for the user.',
    })
    @ApiOkResponse({
        description: AUTH_RESPONSE_MESSAGES.OTP_VERIFIED,
        type: VerifyOtpResponseDto,
    })
    @ApiUnprocessableEntityResponse({
        description: 'Invalid phone number or request data.',
    })
    @ApiUnauthorizedResponse({
        description: 'Invalid or expired OTP.',
    })
    async verifyOtp(
        @Body() body: VerifyOtpDto,
    ): Promise<AuthApiResponse<OtpVerificationResult>> {
        const result = await this.authService.verifyOtp(
            body.countryCode,
            body.phoneNumber,
            body.code,
        );

        return {
            success: true,
            message: AUTH_RESPONSE_MESSAGES.OTP_VERIFIED,
            data: result,
        };
    }

    /**
     * Authenticates a user using a Firebase ID token.
     *
     * @param body Firebase authentication token.
     * @returns Authenticated user information and token pair.
     */
    @Post('authenticate')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Authenticate with Firebase',
        description:
            'Verifies the Firebase ID token, resolves the HAP user by the verified Firebase email, and creates an authenticated HAP session.',
    })
    @ApiOkResponse({
        description: AUTH_RESPONSE_MESSAGES.AUTHENTICATION_SUCCESSFUL,
        type: AuthenticateResponseDto,
    })
    @ApiUnauthorizedResponse({
        description:
            'Invalid or expired Firebase ID token, missing verified email, or HAP user not found.',
    })
    async authenticate(
        @Body() body: AuthenticateDto,
    ): Promise<AuthApiResponse<AuthenticateResult>> {
        const result = await this.authService.authenticate(body.idToken);

        return {
            success: true,
            message: AUTH_RESPONSE_MESSAGES.AUTHENTICATION_SUCCESSFUL,
            data: result,
        };
    }

    /**
     * Rotates the current refresh token and returns a new token pair.
     *
     * @param body Refresh token used to create a new token pair.
     * @returns Authenticated user information and rotated token pair.
     */
    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Refresh access token',
        description:
            'Validates and rotates the refresh token to issue a new access and refresh token pair.',
    })
    @ApiOkResponse({
        description: AUTH_RESPONSE_MESSAGES.TOKEN_REFRESHED_SUCCESSFULLY,
        type: RefreshTokenResponseDto,
    })
    @ApiUnauthorizedResponse({
        description:
            'Invalid, expired, revoked, or already-used refresh token.',
    })
    async refresh(
        @Body() body: RefreshTokenDto,
    ): Promise<AuthApiResponse<AuthenticateResult>> {
        const result = await this.authService.refresh(body.refreshToken);

        return {
            success: true,
            message: AUTH_RESPONSE_MESSAGES.TOKEN_REFRESHED_SUCCESSFULLY,
            data: result,
        };
    }

    /**
     * Logs out the currently authenticated session.
     *
     * @param currentUser Authenticated user extracted from the JWT session.
     * @returns Successful response with no data.
     */
    @Post('logout')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Logout current session',
        description: 'Revokes the currently authenticated session.',
    })
    @ApiOkResponse({
        description: AUTH_RESPONSE_MESSAGES.LOGGED_OUT_SUCCESSFULLY,
        type: LogoutResponseDto,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async logout(
        @CurrentUser() currentUser: AuthenticatedUser,
    ): Promise<AuthApiResponse<null>> {
        await this.authService.logout(currentUser.sessionId);

        return {
            success: true,
            message: AUTH_RESPONSE_MESSAGES.LOGGED_OUT_SUCCESSFULLY,
            data: null,
        };
    }

    /**
     * Logs out the user from all active sessions.
     *
     * @param currentUser Authenticated user extracted from the JWT session.
     * @returns Successful response with no data.
     */
    @Post('logout-all')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Logout all sessions',
        description:
            'Revokes all active sessions belonging to the authenticated user.',
    })
    @ApiOkResponse({
        description: AUTH_RESPONSE_MESSAGES.ALL_SESSIONS_REVOKED_SUCCESSFULLY,
        type: LogoutAllResponseDto,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async logoutAll(
        @CurrentUser() currentUser: AuthenticatedUser,
    ): Promise<AuthApiResponse<null>> {
        await this.authService.logoutAll(currentUser.userId);

        return {
            success: true,
            message: AUTH_RESPONSE_MESSAGES.ALL_SESSIONS_REVOKED_SUCCESSFULLY,
            data: null,
        };
    }
}
