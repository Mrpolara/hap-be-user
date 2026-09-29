// src/modules/auth/dto/response/logout.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

/**
 * Response returned after successfully logging out the current session.
 *
 * The authenticated session is revoked and no additional response data
 * is returned to the client.
 */
export class LogoutResponseDto {
    /**
     * Indicates whether logout was successful.
     */
    @ApiProperty({
        description: 'Indicates whether the logout operation was successful.',
        example: true,
    })
    success: boolean;

    /**
     * Human-readable logout result message.
     */
    @ApiProperty({
        description: 'Success message describing the logout result.',
        example: 'Logged out successfully',
    })
    message: string;

    /**
     * No response data is returned after logout.
     */
    @ApiProperty({
        description: 'No additional data is returned after sending the OTP.',
        nullable: true,
        example: null,
        type: Object,
    })
    data: Record<string, never> | null;
}
