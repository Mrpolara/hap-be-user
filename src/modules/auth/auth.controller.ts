// src/modules/auth/auth.controller.ts

import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Post,
    UseGuards,
} from '@nestjs/common';

import { AUTH_RESPONSE_MESSAGES } from './response-messages.constants';
import { AuthService } from './auth.service';
import { AuthenticateDto } from './dto/authenticate.dto';
import { SendOtpDto } from './dto/send-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

import type {
    AuthApiResponse,
    AuthenticatedUser,
    AuthenticateResult,
    OtpVerificationResult,
} from './auth.types';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) {}

    @Post('otp/send')
    @HttpCode(HttpStatus.OK)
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

    @Post('otp/verify')
    @HttpCode(HttpStatus.OK)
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

    @Post('authenticate')
    @HttpCode(HttpStatus.OK)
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

    @Post('refresh')
    @HttpCode(HttpStatus.OK)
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

    @Post('logout')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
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

    @Post('logout-all')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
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
