// src/modules/customers/customers-addresses/dto/create-customer-address.dto.ts

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

/**
 * Data required to create a customer address.
 *
 * An address belongs to the authenticated customer's profile.
 * The customer ID is resolved internally from the authenticated user.
 */
export class CreateCustomerAddressDto {
    /**
     * Primary address line.
     */
    @ApiProperty({
        description: 'Primary address line.',
        example: '123, Main Road',
        maxLength: 255,
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    addressLine1: string;

    /**
     * Optional secondary address information such as apartment,
     * building, floor, or landmark.
     */
    @ApiPropertyOptional({
        description:
            'Secondary address information such as apartment, building, floor, or landmark.',
        example: 'Apartment 402, Sunrise Residency',
        maxLength: 255,
    })
    @IsOptional()
    @IsString()
    @MaxLength(255)
    addressLine2?: string;

    /**
     * City where the address is located.
     */
    @ApiProperty({
        description: 'City where the address is located.',
        example: 'Ahmedabad',
        maxLength: 100,
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    city: string;

    /**
     * State or administrative region where the address is located.
     */
    @ApiProperty({
        description: 'State or administrative region.',
        example: 'Gujarat',
        maxLength: 100,
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    state: string;

    /**
     * Postal or ZIP code for the address.
     */
    @ApiProperty({
        description: 'Postal or ZIP code.',
        example: '380007',
        maxLength: 20,
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(20)
    postalCode: string;

    /**
     * Country where the address is located.
     *
     * The service/database can provide the default when this value
     * is omitted, depending on the configured schema behavior.
     */
    @ApiPropertyOptional({
        description: 'Country where the address is located.',
        example: 'India',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    country?: string;

    /**
     * Determines whether this address should be marked as the
     * customer's default address.
     */
    @ApiPropertyOptional({
        description: 'Whether this address should be the default address.',
        example: true,
        default: false,
    })
    @IsOptional()
    @IsBoolean()
    isDefault?: boolean;
}
