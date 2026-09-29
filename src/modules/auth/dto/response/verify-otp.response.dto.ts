// src/modules/auth/dto/response/verify-otp.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';

/**
 * Authentication data returned after successful OTP verification.
 */
export class VerifyOtpResponseDataDto {
    /**
     * Authenticated HAP user.
     */
    @ApiProperty({
        description: 'Authenticated HAP user.',
        type: () => AuthUserResponseDto,
    })
    user: AuthUserResponseDto;

    /**
     * Short-lived JWT access token.
     */
    @ApiProperty({
        description:
            'JWT access token used to authenticate protected API requests.',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    accessToken: string;

    /**
     * Long-lived JWT refresh token used to obtain new access tokens.
     */
    @ApiProperty({
        description:
            'JWT refresh token used to obtain a new access token when the current access token expires.',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    refreshToken: string;
}

/**
 * Response returned after successful OTP verification.
 *
 * A successful verification creates an authenticated HAP session
 * and returns the corresponding access and refresh tokens.
 */
export class VerifyOtpResponseDto {
    /**
     * Indicates whether OTP verification was successful.
     */
    @ApiProperty({
        description: 'Indicates whether the OTP verification was successful.',
        example: true,
    })
    success: boolean;

    /**
     * Human-readable result message.
     */
    @ApiProperty({
        description: 'Success message describing the verification result.',
        example: 'OTP verified successfully',
    })
    message: string;

    /**
     * Authentication data created after successful OTP verification.
     */
    @ApiProperty({
        description:
            'Authenticated user information and newly issued authentication tokens.',
        type: () => VerifyOtpResponseDataDto,
    })
    data: VerifyOtpResponseDataDto;
}
