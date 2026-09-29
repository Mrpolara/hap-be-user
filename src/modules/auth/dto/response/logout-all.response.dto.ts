// src/modules/auth/dto/response/logout-all.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

/**
 * Response returned after successfully logging out from all sessions.
 *
 * All active authentication sessions belonging to the authenticated
 * user are revoked and no additional response data is returned.
 */
export class LogoutAllResponseDto {
    /**
     * Indicates whether logout from all sessions was successful.
     */
    @ApiProperty({
        description:
            'Indicates whether all active sessions were successfully revoked.',
        example: true,
    })
    success: boolean;

    /**
     * Human-readable logout result message.
     */
    @ApiProperty({
        description: 'Success message describing the logout-all result.',
        example: 'All sessions revoked successfully',
    })
    message: string;

    /**
     * No response data is returned after revoking all sessions.
     */
    @ApiProperty({
        description: 'No additional data is returned after sending the OTP.',
        nullable: true,
        example: null,
        type: Object,
    })
    data: Record<string, never> | null;
}
