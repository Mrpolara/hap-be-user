// src/modules/auth/dto/response/auth-user.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

/**
 * Represents the authenticated HAP user returned by authentication endpoints.
 *
 * This DTO defines the public user representation exposed through the
 * authentication API and should contain only fields that are safe to
 * return to the client.
 */
export class AuthUserResponseDto {
    /**
     * Internal HAP user identifier.
     */
    @ApiProperty({
        description: 'Unique identifier of the authenticated HAP user.',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    id: string;

    // Add the remaining publicly exposed User fields
    // from your actual User type here.
}
