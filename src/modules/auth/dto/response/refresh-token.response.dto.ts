// src/modules/auth/dto/response/refresh-token.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';

/**
 * Authentication data returned after successful refresh-token rotation.
 */
export class RefreshTokenResponseDataDto {
    /**
     * Authenticated HAP user.
     */
    @ApiProperty({
        description: 'Authenticated HAP user.',
        type: () => AuthUserResponseDto,
    })
    user: AuthUserResponseDto;

    /**
     * Newly issued short-lived JWT access token.
     */
    @ApiProperty({
        description: 'New JWT access token.',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    accessToken: string;

    /**
     * Newly issued long-lived JWT refresh token.
     */
    @ApiProperty({
        description: 'New JWT refresh token.',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    refreshToken: string;
}

/**
 * Response returned after successful refresh-token rotation.
 *
 * The previous refresh token is invalidated and a new access and
 * refresh token pair is returned.
 */
export class RefreshTokenResponseDto {
    /**
     * Indicates whether token refresh was successful.
     */
    @ApiProperty({
        description: 'Indicates whether token refresh was successful.',
        example: true,
    })
    success: boolean;

    /**
     * Human-readable token refresh result message.
     */
    @ApiProperty({
        description: 'Success message describing the token refresh result.',
        example: 'Token refreshed successfully',
    })
    message: string;

    /**
     * Authentication data containing the rotated token pair.
     */
    @ApiProperty({
        description:
            'Authenticated user information and the newly rotated authentication tokens.',
        type: () => RefreshTokenResponseDataDto,
    })
    data: RefreshTokenResponseDataDto;
}
