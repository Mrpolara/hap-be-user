// src/modules/auth/dto/send-otp.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, Matches } from 'class-validator';

export class SendOtpDto {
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
     * Channel through which the OTP should be delivered.
     */
    @ApiProperty({
        description: 'OTP delivery channel.',
        enum: ['sms', 'whatsapp'],
        example: 'sms',
    })
    @IsIn(['sms', 'whatsapp'])
    channel: 'sms' | 'whatsapp';
}
