// src/modules/customers/dto/customers-profile.dto.ts

import { ApiProperty } from '@nestjs/swagger';

export class CustomerUserProfileDto {
    /**
     * User's first name.
     */
    @ApiProperty({
        description: "User's first name.",
        example: 'Dhruv',
        nullable: true,
    })
    firstName: string | null;

    /**
     * User's last name.
     */
    @ApiProperty({
        description: "User's last name.",
        example: 'Polara',
        nullable: true,
    })
    lastName: string | null;

    /**
     * URL of the user's profile picture.
     */
    @ApiProperty({
        description: "URL of the user's profile picture.",
        example: 'https://example.com/profile-picture.jpg',
        nullable: true,
    })
    profilePicture: string | null;

    /**
     * Phone number without the country calling code.
     */
    @ApiProperty({
        description: 'Phone number without the country calling code.',
        example: '9876543210',
        nullable: true,
    })
    phoneNumber: string | null;

    /**
     * Phone number in E.164 format.
     */
    @ApiProperty({
        description: 'Phone number in E.164 format.',
        example: '+919876543210',
        nullable: true,
    })
    e164PhoneNumber: string | null;

    /**
     * Country calling code.
     */
    @ApiProperty({
        description: 'Country calling code.',
        example: '+91',
        nullable: true,
    })
    countryCode: string | null;

    /**
     * User's email address.
     */
    @ApiProperty({
        description: "User's email address.",
        example: 'dhruv@example.com',
        nullable: true,
    })
    email: string | null;

    /**
     * User's preferred language.
     */
    @ApiProperty({
        description: "User's preferred language.",
        example: 'eng',
        nullable: true,
    })
    language: string | null;
}

export class CustomerKycDto {
    /**
     * Current KYC verification status.
     */
    @ApiProperty({
        description: 'Current KYC verification status.',
        example: 'pending',
    })
    kycStatus: string;

    /**
     * Customer KYC documents.
     */
    @ApiProperty({
        description: 'Customer KYC documents.',
        isArray: true,
        type: Object,
    })
    documents: object[];
}

export class CustomerProfileDto {
    /**
     * Common user information shared across customer and owner roles.
     */
    @ApiProperty({
        description: 'Common user information.',
        type: () => CustomerUserProfileDto,
    })
    user: CustomerUserProfileDto;

    /**
     * Customer-specific profile information.
     */
    @ApiProperty({
        description: 'Customer-specific profile information.',
        type: () => CustomerKycDto,
    })
    customerProfile: {
        /**
         * Indicates whether the customer is fully verified.
         */
        customerStatus: string;

        /**
         * Verification requirements that are still incomplete.
         */
        remainingVerification: string[];

        /**
         * Verification requirements that are already complete.
         */
        completedVerification: string[];

        /**
         * Customer KYC information.
         */
        kyc: CustomerKycDto;
    };
}
