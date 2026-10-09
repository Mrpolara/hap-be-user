// src/modules/customers/customers-addresses/dto/request/create-customer-address.request.dto.ts

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

export class CreateCustomerAddressRequestDto {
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
     * Secondary address information such as apartment, building, floor, or landmark.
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
     * State or administrative region.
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
     * Postal or ZIP code.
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
     */
    @ApiPropertyOptional({
        description: 'Country where the address is located.',
        example: 'India',
        default: 'India',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    country?: string;

    /**
     * Indicates whether this address should be the customer's default address.
     */
    @ApiPropertyOptional({
        description:
            "Whether this address should be the customer's default address.",
        example: true,
        default: false,
    })
    @IsOptional()
    @IsBoolean()
    isDefault?: boolean;
}
