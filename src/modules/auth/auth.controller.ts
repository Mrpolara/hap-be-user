// src/modules/auth/auth.controller.ts

import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Post,
    UseGuards,
    SetMetadata,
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

import { RefreshTokenDto } from './dto/request/refresh-token.request.dto';
import { SendOtpDto } from './dto/request/send-otp.request.dto';
import { VerifyOtpDto } from './dto/request/verify-otp.request.dto';

import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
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

/*
 * OTP login, refresh, and logout under /api/v1/auth.
 * Send, verify, and refresh are @Public. Logout requires the global JWT.
 * Auth routes also carry the auth rate-limit metadata.
 */
@ApiTags('Auth')
@SetMetadata('authRateLimited', true)
@Controller({
    path: 'auth',
    version: '1',
})
export class AuthController {
    constructor(private readonly authService: AuthService) {}

    @Post('send-otp')
    @SetMetadata('authSendOtp', true)
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Send OTP',
        description:
            'Sends a verification OTP to the provided phone number through SMS.',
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

        return apiSuccess(AUTH_RESPONSE_MESSAGES.OTP_SENT, null);
    }

    @Post('verify-otp')
    @Public()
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

        return apiSuccess(AUTH_RESPONSE_MESSAGES.OTP_VERIFIED, result);
    }

    @Post('refresh')
    @Public()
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

        return apiSuccess(
            AUTH_RESPONSE_MESSAGES.TOKEN_REFRESHED_SUCCESSFULLY,
            result,
        );
    }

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

        return apiSuccess(AUTH_RESPONSE_MESSAGES.LOGGED_OUT_SUCCESSFULLY, null);
    }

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

        return apiSuccess(
            AUTH_RESPONSE_MESSAGES.ALL_SESSIONS_REVOKED_SUCCESSFULLY,
            null,
        );
    }
}
