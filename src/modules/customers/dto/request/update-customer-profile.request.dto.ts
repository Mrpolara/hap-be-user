// src/modules/customers/dto/request/update-customer-profile.request.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateCustomerProfileRequestDto {
    /**
     * User's first name.
     */
    @ApiPropertyOptional({
        description: "User's first name.",
        example: 'Dhruv',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    firstName?: string;

    /**
     * User's last name.
     */
    @ApiPropertyOptional({
        description: "User's last name.",
        example: 'Polara',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    lastName?: string;

    /**
     * URL of the user's profile picture.
     */
    @ApiPropertyOptional({
        description: "URL of the user's profile picture.",
        example: 'https://example.com/profile-picture.jpg',
        maxLength: 1024,
    })
    @IsOptional()
    @IsString()
    @MaxLength(1024)
    profilePicture?: string;

    /**
     * User's preferred language.
     */
    @ApiPropertyOptional({
        description: "User's preferred language.",
        example: 'eng',
        maxLength: 10,
    })
    @IsOptional()
    @IsString()
    @MaxLength(10)
    language?: string;
}
