// src/modules/auth/dto/send-otp.dto.ts

import { IsIn, IsNotEmpty, IsString, Matches } from 'class-validator';

export class SendOtpDto {
    @IsString()
    @IsNotEmpty()
    @Matches(/^\d{1,4}$/, {
        message: 'countryCode must contain 1 to 4 digits',
    })
    countryCode: string;

    @IsString()
    @IsNotEmpty()
    phoneNumber: string;

    @IsIn(['sms', 'whatsapp'])
    channel: 'sms' | 'whatsapp';
}
