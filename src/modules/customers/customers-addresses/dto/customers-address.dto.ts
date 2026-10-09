// src/modules/customers/dto/customer-address.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import type { CustomerAddress } from '@/database/types';

export class CustomerAddressDto {
    /**
     * Unique identifier of the customer address.
     */
    @ApiProperty({
        description: 'Unique identifier of the customer address.',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    id: CustomerAddress['id'];

    /**
     * Primary address line.
     */
    @ApiProperty({
        description: 'Primary address line.',
        example: '123, Main Road',
    })
    addressLine1: CustomerAddress['addressLine1'];

    /**
     * Secondary address information such as apartment, building, floor, or landmark.
     */
    @ApiProperty({
        description:
            'Secondary address information such as apartment, building, floor, or landmark.',
        example: 'Apartment 402, Sunrise Residency',
        nullable: true,
    })
    addressLine2: CustomerAddress['addressLine2'];

    /**
     * City where the address is located.
     */
    @ApiProperty({
        description: 'City where the address is located.',
        example: 'Ahmedabad',
    })
    city: CustomerAddress['city'];

    /**
     * State or administrative region.
     */
    @ApiProperty({
        description: 'State or administrative region.',
        example: 'Gujarat',
    })
    state: CustomerAddress['state'];

    /**
     * Postal or ZIP code.
     */
    @ApiProperty({
        description: 'Postal or ZIP code.',
        example: '380007',
    })
    postalCode: CustomerAddress['postalCode'];

    /**
     * Country where the address is located.
     */
    @ApiProperty({
        description: 'Country where the address is located.',
        example: 'India',
    })
    country: CustomerAddress['country'];

    /**
     * Indicates whether this is the customer's default address.
     */
    @ApiProperty({
        description: "Whether this is the customer's default address.",
        example: true,
    })
    isDefault: CustomerAddress['isDefault'];

    /**
     * Timestamp when the address was created.
     */
    @ApiProperty({
        description: 'Timestamp when the address was created.',
        example: '2026-09-29T10:00:00.000Z',
    })
    createdAt: CustomerAddress['createdAt'];

    /**
     * Timestamp when the address was last updated.
     */
    @ApiProperty({
        description: 'Timestamp when the address was last updated.',
        example: '2026-09-29T10:30:00.000Z',
    })
    updatedAt: CustomerAddress['updatedAt'];
}
