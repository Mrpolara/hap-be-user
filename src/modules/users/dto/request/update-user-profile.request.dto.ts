import { AtLeastOneField } from '@/common/validators/at-least-one-field.validator';
// src/modules/users/dto/request/update-user-profile.request.dto.ts

import { ApiHideProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsEmpty,
    IsIn,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

export class UpdateUserProfileRequestDto {
    @ApiHideProperty()
    @IsEmpty()
    @AtLeastOneField(['firstName', 'lastName', 'profilePicture', 'language'])
    private readonly _profile?: never;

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
     * Server-issued storage key of the user's profile picture.
     */
    @ApiPropertyOptional({
        description: "Server-issued storage key of the user's profile picture.",
        example:
            'uat/users/550e8400-e29b-41d4-a716-446655440000/profile/550e8400-e29b-41d4-a716-446655440001',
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
        example: 'en',
        enum: ['en', 'hi', 'gu'],
    })
    @IsOptional()
    @IsString()
    @IsIn(['en', 'hi', 'gu'])
    language?: string;
}
