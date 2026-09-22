// src/modules/auth/dto/verify-otp.dto.ts

import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyOtpDto {
    @IsString()
    @IsNotEmpty()
    @Matches(/^\d{1,4}$/, {
        message: 'countryCode must contain 1 to 4 digits',
    })
    countryCode: string;

    @IsString()
    @IsNotEmpty()
    phoneNumber: string;

    @IsString()
    @IsNotEmpty()
    @Matches(/^\d{6}$/, {
        message: 'code must be a 6-digit OTP',
    })
    code: string;
}
