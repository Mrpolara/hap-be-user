import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsDateString,
    IsEnum,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';

import { vehicleDocumentTypeEnum } from '@/database/schema';

export class AddOwnerVehicleDocumentRequestDto {
    @ApiProperty({ enum: vehicleDocumentTypeEnum.enumValues })
    @IsEnum(vehicleDocumentTypeEnum.enumValues)
    documentType: (typeof vehicleDocumentTypeEnum.enumValues)[number];
    @ApiProperty({ maxLength: 500 })
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    storageKey: string;
    @ApiPropertyOptional({ maxLength: 100 })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    documentNumber?: string;
    @ApiPropertyOptional({ format: 'date-time' })
    @IsOptional()
    @IsDateString()
    expiresAt?: string;
}
