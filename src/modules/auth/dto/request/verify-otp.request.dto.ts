// src/modules/auth/dto/verify-otp.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyOtpDto {
    /**
     * International country calling code without the `+` prefix.
     */
    @ApiProperty({
        description: 'Country calling code without the + prefix.',
        example: '91',
    })
    @IsString()
    @IsNotEmpty()
    @Matches(/^\d{1,4}$/, {
        message: 'countryCode must contain 1 to 4 digits',
    })
    countryCode: string;

    /**
     * National phone number without the country calling code.
     */
    @ApiProperty({
        description: 'Phone number without the country calling code.',
        example: '9876543210',
    })
    @IsString()
    @IsNotEmpty()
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
