import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsEnum,
    IsLatitude,
    IsLongitude,
    IsNumberString,
    IsOptional,
    IsPositive,
    IsString,
    IsUUID,
    MaxLength,
    Min,
} from 'class-validator';

import {
    fuelTypeEnum,
    transmissionEnum,
    vehicleTypeEnum,
} from '@/database/schema';

export class CreateOwnerVehicleRequestDto {
    @ApiProperty({ maxLength: 100 }) @IsString() @MaxLength(100) brand: string;
    @ApiProperty({ maxLength: 100 }) @IsString() @MaxLength(100) model: string;
    @ApiProperty({ maxLength: 30 })
    @IsString()
    @MaxLength(30)
    registrationNumber: string;
    @ApiProperty({ minimum: 1900 })
    @IsPositive()
    @Min(1900)
    manufacturingYear: number;
    @ApiProperty({ minimum: 1 }) @IsPositive() seatingCapacity: number;
    @ApiProperty({ maxLength: 50 }) @IsString() @MaxLength(50) color: string;
    @ApiProperty({ example: '1200.00' }) @IsNumberString() dailyRate: string;
    @ApiPropertyOptional({ example: '100.00' })
    @IsOptional()
    @IsNumberString()
    hourlyRate?: string;
    @ApiPropertyOptional({ example: '0.00' })
    @IsOptional()
    @IsNumberString()
    securityDeposit?: string;
    @ApiProperty() @IsLatitude() latitude: number;
    @ApiProperty() @IsLongitude() longitude: number;
    @ApiProperty() @IsBoolean() instantBook: boolean;
    @ApiProperty({ description: 'Whether this vehicle is used commercially.' })
    @IsBoolean()
    commercialUse: boolean;
    @ApiProperty({ enum: vehicleTypeEnum.enumValues })
    @IsEnum(vehicleTypeEnum.enumValues)
    vehicleType: (typeof vehicleTypeEnum.enumValues)[number];
    @ApiProperty({ enum: transmissionEnum.enumValues })
    @IsEnum(transmissionEnum.enumValues)
    transmission: (typeof transmissionEnum.enumValues)[number];
    @ApiProperty({ enum: fuelTypeEnum.enumValues })
    @IsEnum(fuelTypeEnum.enumValues)
    fuelType: (typeof fuelTypeEnum.enumValues)[number];
    @ApiProperty({ maxLength: 100 }) @IsString() @MaxLength(100) area: string;
    @ApiProperty() @IsUUID() cityId: string;
}
