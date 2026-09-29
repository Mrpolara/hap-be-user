// src/modules/customers/documents/dto/create-customer-document.dto.ts

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsDateString,
    IsIn,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

import { documentTypeEnum } from '@/database/schema';

/**
 * Data required to create a customer document.
 *
 * The customer ID is resolved internally from the authenticated user.
 */
export class CreateCustomerDocumentDto {
    /**
     * Type of document being submitted.
     */
    @ApiProperty({
        description: 'Type of document being submitted.',
        example: 'driving_license',
        enum: documentTypeEnum.enumValues,
    })
    @IsIn(documentTypeEnum.enumValues)
    documentType: (typeof documentTypeEnum.enumValues)[number];

    /**
     * Document identification number, when applicable.
     */
    @ApiPropertyOptional({
        description: 'Document identification number, when applicable.',
        example: 'GJ01 20250012345',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    documentNumber?: string;

    /**
     * Storage key identifying the uploaded document in object storage.
     */
    @ApiProperty({
        description: 'Storage key of the uploaded document.',
        example: 'customers/documents/customer-123/driving-license-front.jpg',
        maxLength: 500,
    })
    @IsString()
    @MaxLength(500)
    storageKey: string;

    /**
     * Optional expiration date of the document.
     */
    @ApiPropertyOptional({
        description: 'Expiration date of the document in ISO 8601 format.',
        example: '2030-12-31T00:00:00.000Z',
        nullable: true,
    })
    @IsOptional()
    @IsDateString()
    expiresAt?: string | null;
}
