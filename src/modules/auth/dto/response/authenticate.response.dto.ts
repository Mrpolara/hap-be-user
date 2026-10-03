// src/modules/auth/dto/response/authenticate.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';

/**
 * Authentication data returned after successful Firebase authentication
 * and HAP user lookup.
 */
export class AuthenticateResponseDataDto {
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
     * Long-lived JWT refresh token.
     */
    @ApiProperty({
        description:
            'JWT refresh token used to obtain a new access token when the current access token expires.',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    refreshToken: string;
}

/**
 * Response returned after successful Firebase authentication.
 *
 * Firebase verifies the external identity, while HAP creates its own
 * authenticated session and returns the corresponding access and
 * refresh token pair.
 */
export class AuthenticateResponseDto {
    /**
     * Indicates whether authentication was successful.
     */
    @ApiProperty({
        description: 'Indicates whether authentication was successful.',
        example: true,
    })
    success: boolean;

    /**
     * Human-readable authentication result message.
     */
    @ApiProperty({
        description: 'Success message describing the authentication result.',
        example: 'Authentication successful',
    })
    message: string;

    /**
     * Authentication data created after successful authentication.
     */
    @ApiProperty({
        description:
            'Authenticated user information and newly issued authentication tokens.',
        type: () => AuthenticateResponseDataDto,
    })
    data: AuthenticateResponseDataDto;
}
