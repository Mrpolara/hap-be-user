// src/modules/auth/dto/response/verify-otp.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';
import { userRoleEnum } from '@/database/schema';
import type { UserRole } from '@/database/types';

/**
 * Response data returned after successful OTP verification.
 */
export class VerifyOtpResponseDataDto {
    @ApiProperty({
        description: 'True only when this request created the user.',
        example: true,
    })
    isNewUser: boolean;

    /**
     * Authenticated HAP user.
     */
    @ApiProperty({
        description: 'Authenticated HAP user.',
        type: AuthUserResponseDto,
    })
    user: AuthUserResponseDto;

    /**
     * Authenticated customer profile.
     */
    @ApiProperty({
        description: 'Current roles from the database.',
        enum: userRoleEnum.enumValues,
        isArray: true,
    })
    roles: UserRole[];

    @ApiProperty({ description: 'Whether first name has been supplied.' })
    isOnboarded: boolean;

    /**
     * JWT access token used to authenticate API requests.
     */
    @ApiProperty({
        description: 'JWT access token used to authenticate API requests.',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    accessToken: string;

    /**
     * JWT refresh token used to obtain a new access token.
     */
    @ApiProperty({
        description: 'JWT refresh token used to obtain a new access token.',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    refreshToken: string;
}

/**
 * Standard API response returned after successful OTP verification.
 */
export class VerifyOtpResponseDto {
    /**
     * Indicates whether the OTP verification succeeded.
     */
    @ApiProperty({
        description: 'Indicates whether the OTP verification succeeded.',
        example: true,
    })
    success: boolean;

    /**
     * Human-readable response message.
     */
    @ApiProperty({
        description: 'Human-readable response message.',
        example: 'OTP verified successfully.',
    })
    message: string;

    /**
     * Authenticated user, customer profile, and authentication tokens.
     */
    @ApiProperty({
        description:
            'Authenticated user, customer profile, and authentication tokens.',
        type: VerifyOtpResponseDataDto,
    })
    data: VerifyOtpResponseDataDto;
}
