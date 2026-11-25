// src/modules/users/dto/user-address.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import type { UserAddress } from '@/database/types';

export class UserAddressDto {
    /**
     * Unique identifier of the user address.
     */
    @ApiProperty({
        description: 'Unique identifier of the user address.',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    id: UserAddress['id'];

    /**
     * Primary address line.
     */
    @ApiProperty({
        description: 'Primary address line.',
        example: '123, Main Road',
    })
    addressLine1: UserAddress['addressLine1'];

    /**
     * Secondary address information such as apartment, building, floor, or landmark.
     */
    @ApiProperty({
        description:
            'Secondary address information such as apartment, building, floor, or landmark.',
        example: 'Apartment 402, Sunrise Residency',
        nullable: true,
    })
    addressLine2: UserAddress['addressLine2'];

    /**
     * City where the address is located.
     */
    @ApiProperty({
        description: 'City where the address is located.',
        example: 'Ahmedabad',
    })
    city: UserAddress['city'];

    /**
     * State or administrative region.
     */
    @ApiProperty({
        description: 'State or administrative region.',
        example: 'Gujarat',
    })
    state: UserAddress['state'];

    /**
     * Postal or ZIP code.
     */
    @ApiProperty({
        description: 'Postal or ZIP code.',
        example: '380007',
    })
    postalCode: UserAddress['postalCode'];

    /**
     * Country where the address is located.
     */
    @ApiProperty({
        description: 'Country where the address is located.',
        example: 'India',
    })
    country: UserAddress['country'];

    /**
     * Indicates whether this is the user's default address.
     */
    @ApiProperty({
        description: "Whether this is the user's default address.",
        example: true,
    })
    isDefault: UserAddress['isDefault'];

    /**
     * Timestamp when the address was created.
     */
    @ApiProperty({
        description: 'Timestamp when the address was created.',
        example: '2026-09-29T10:00:00.000Z',
    })
    createdAt: UserAddress['createdAt'];

    /**
     * Timestamp when the address was last updated.
     */
    @ApiProperty({
        description: 'Timestamp when the address was last updated.',
        example: '2026-09-29T10:30:00.000Z',
    })
    updatedAt: UserAddress['updatedAt'];
}
