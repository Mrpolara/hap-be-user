// src/modules/customers/documents/dto/create-customer-document.dto.ts

import {
    IsDateString,
    IsIn,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

import { documentTypeEnum } from '@/database/schema';

export class CreateCustomerDocumentDto {
    @IsIn(documentTypeEnum.enumValues)
    documentType: (typeof documentTypeEnum.enumValues)[number];

    @IsOptional()
    @IsString()
    @MaxLength(100)
    documentNumber?: string;

    @IsString()
    @MaxLength(500)
    storageKey: string;

    @IsOptional()
    @IsDateString()
    expiresAt?: string | null;
}
