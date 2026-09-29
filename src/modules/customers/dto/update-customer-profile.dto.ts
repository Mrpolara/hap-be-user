// src/modules/customers/dto/update-customer-profile.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Data allowed when updating the authenticated customer's profile.
 *
 * Only profile name fields can currently be updated through this DTO.
 */
export class UpdateCustomerProfileDto {
    /**
     * Customer's first name.
     */
    @ApiPropertyOptional({
        description: "Customer's first name.",
        example: 'Dhruv',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    firstName?: string;

    /**
     * Customer's last name.
     */
    @ApiPropertyOptional({
        description: "Customer's last name.",
        example: 'Polara',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    lastName?: string;
}
