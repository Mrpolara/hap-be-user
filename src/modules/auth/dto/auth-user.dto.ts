// src/modules/auth/dto/response/auth-user.dto.ts

import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import type { User } from '@/database/types';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Represents the authenticated HAP user returned by authentication endpoints.
 *
 * This DTO defines the public user representation exposed through the
 * authentication API and should contain only fields that are safe to
 * return to the client.
 */
export class AuthUserResponseDto {
    @ApiProperty({ format: 'uuid' })
    id: string;

    static from(
        user: User,
        profilePicture: string | null,
    ): AuthUserResponseDto {
        const phone = user.phoneE164
            ? parsePhoneNumberFromString(user.phoneE164)
            : undefined;
        return {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            profilePicture,
            language: user.language,
            countryCode: phone ? `+${phone.countryCallingCode}` : null,
            phoneNumber: phone?.nationalNumber ?? null,
            email: user.email,
        };
    }

    /**
     * User's first name.
     */
    @ApiProperty({
        description: "Authenticated user's first name.",
        example: 'Dhruv',
        nullable: true,
    })
    firstName: string | null;

    /**
     * User's last name.
     */
    @ApiProperty({
        description: "Authenticated user's last name.",
        example: 'Polara',
        nullable: true,
    })
    lastName: string | null;

    /**
     * User's profile picture URL.
     */
    @ApiProperty({
        description: "Authenticated user's profile picture URL.",
        example: 'https://example.com/profile.jpg',
        nullable: true,
    })
    profilePicture: string | null;

    /**
     * User's preferred application language.
     */
    @ApiProperty({
        description: "Authenticated user's preferred application language.",
        example: 'eng',
        nullable: true,
    })
    language: string | null;

    /**
     * International dialing country code.
     */
    @ApiProperty({
        description: "Authenticated user's international dialing country code.",
        example: '+91',
        nullable: true,
    })
    countryCode: string | null;

    /**
     * User's mobile phone number without the country code.
     */
    @ApiProperty({
        description: "Authenticated user's mobile phone number.",
        example: '9876543210',
        nullable: true,
    })
    phoneNumber: string | null;

    /**
     * User's email address.
     */
    @ApiProperty({
        description: "Authenticated user's email address.",
        example: 'dhruv@example.com',
        nullable: true,
    })
    email: string | null;
}
