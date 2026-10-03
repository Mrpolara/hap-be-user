// src/modules/auth/dto/verify-otp.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyOtpDto {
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
     * Six-digit OTP received by the user.
     */
    @ApiProperty({
        description: 'Six-digit OTP received by the user.',
        example: '123456',
    })
    @IsString()
    @IsNotEmpty()
    @Matches(/^\d{6}$/, {
        message: 'code must be a 6-digit OTP',
    })
    code: string;
}
