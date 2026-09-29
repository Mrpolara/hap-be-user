// src/modules/auth/dto/response/send-otp.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

/**
 * Response returned after successfully sending a phone OTP.
 *
 * No sensitive OTP information is returned to the client.
 */
export class SendOtpResponseDto {
    /**
     * Indicates whether the OTP request was successful.
     */
    @ApiProperty({
        description: 'Indicates whether the OTP was sent successfully.',
        example: true,
    })
    success: boolean;

    /**
     * Human-readable result message.
     */
    @ApiProperty({
        description: 'Success message describing the result of the request.',
        example: 'OTP sent successfully',
    })
    message: string;

    /**
     * No response data is returned for this operation.
     */
    @ApiProperty({
        description: 'No additional data is returned after sending the OTP.',
        nullable: true,
        example: null,
        type: Object,
    })
    data: Record<string, never> | null;
}
