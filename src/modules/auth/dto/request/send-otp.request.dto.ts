// src/modules/auth/dto/request/send-otp.request.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, Matches } from 'class-validator';

/**
 * Request payload for sending a one-time password.
 *
 * The country code and phone number are provided separately.
 * The phone number is validated against the provided country code.
 */
export class SendOtpDto {
    /**
     * International dialing country code.
     *
     * @example '+91'
     */
    @ApiProperty({
        description: 'International dialing country code.',
        example: '+91',
    })
    @IsString()
    @IsNotEmpty()
    @Matches(/^\+\d{1,4}$/, {
        message: 'Country code must be a valid international dialing code',
    })
    countryCode: string;

    /**
     * Phone number without the country code.
     *
     * Must contain digits only and must be valid for the
     * provided country code.
     *
     * @example '9876543210'
     */
    @ApiProperty({
        description:
            'Phone number without the country code. Digits only and must be valid for the provided country code.',
        example: '9876543210',
    })
    @IsString()
    @IsNotEmpty()
    @Matches(/^\d+$/, {
        message: 'Phone number must contain digits only',
    })
    phoneNumber: string;

    /**
     * Channel through which the OTP should be delivered.
     *
     * @example 'sms'
     */
    @ApiProperty({
        description: 'OTP delivery channel.',
        enum: ['sms', 'whatsapp'],
        example: 'sms',
    })
    @IsIn(['sms', 'whatsapp'])
    channel: 'sms' | 'whatsapp';
}
