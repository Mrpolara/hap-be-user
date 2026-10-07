// src/modules/customers/dto/customers-profile.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';

/**
 * Represents the KYC information associated with a customer.
 */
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
     * KYC documents associated with the customer.
     */
    @ApiProperty({
        description: 'KYC documents associated with the customer.',
        type: Array,
        isArray: true,
    })
    documents: object[];
}

/**
 * Represents the verification status of an authenticated customer.
 *
 * Contains the current verification state of the customer's
 * email address, phone number, and KYC.
 */
export class CustomerVerificationDto {
    /**
     * Current email verification status.
     */
    @ApiProperty({
        description: 'Current email verification status.',
        example: 'verified',
    })
    isEmail: boolean;

    /**
     * Current phone number verification status.
     */
    @ApiProperty({
        description: 'Current phone number verification status.',
        example: 'verified',
    })
    isPhone: boolean;

    /**
     * Current KYC verification information.
     */
    @ApiProperty({
        description: 'Current KYC verification information.',
        type: CustomerKycDto,
    })
    kyc: CustomerKycDto;
}

/**
 * Represents the authenticated customer's profile.
 *
 * Contains customer-specific information that belongs to the customer
 * entity rather than the common HAP user entity.
 */
export class CustomerUserProfileDto {
    /**
     * Current customer account status.
     */
    @ApiProperty({
        description: 'Current customer account status.',
        example: 'pending',
    })
    customerStatus: string;

    /**
     * Customer verification information.
     */
    @ApiProperty({
        description:
            'Verification status of the authenticated customer, including email, phone number, and KYC.',
        type: CustomerVerificationDto,
    })
    verification: CustomerVerificationDto;
}

/**
 * Represents the complete authenticated customer profile.
 *
 * Combines the public HAP user information with the customer-specific
 * profile information.
 */
export class CustomerProfileDto {
    /**
     * Public authenticated user information.
     *
     * Internal user identifiers are intentionally not exposed
     * to the frontend.
     */
    @ApiProperty({
        description: 'Public authenticated user information.',
        type: AuthUserResponseDto,
    })
    user: AuthUserResponseDto;

    /**
     * Customer-specific profile information.
     */
    @ApiProperty({
        description: 'Customer-specific profile information.',
        type: CustomerUserProfileDto,
    })
    customerProfile: CustomerUserProfileDto;
}
