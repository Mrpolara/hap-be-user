// src/modules/auth/dto/response/verify-otp.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';
import { CustomerUserProfileDto } from '@/modules/customers/dto/customers-profile.dto';

/**
 * Response data returned after successful OTP verification.
 */
export class VerifyOtpResponseDataDto {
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
        description: 'Authenticated customer profile.',
        type: CustomerUserProfileDto,
    })
    customer: CustomerUserProfileDto;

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
