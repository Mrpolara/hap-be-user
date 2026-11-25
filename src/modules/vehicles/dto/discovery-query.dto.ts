import { Transform } from 'class-transformer';
import {
    IsArray,
    IsDateString,
    IsIn,
    IsNumber,
    IsOptional,
    IsString,
    IsUUID,
    Max,
    MaxLength,
    Min,
} from 'class-validator';

import {
    fuelTypeEnum,
    transmissionEnum,
    vehicleTypeEnum,
} from '@/database/schema';

const array = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',').filter(Boolean) : value;

export class DiscoveryQueryDto {
    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsNumber()
    @Min(-90)
    @Max(90)
    lat?: number;

    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsNumber()
    @Min(-180)
    @Max(180)
    lng?: number;

    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsNumber()
    @Min(1)
    radiusKm?: number;
    @IsOptional() @IsUUID() cityId?: string;
    @IsOptional()
    @IsDateString()
    startAt?: string;

    @IsOptional()
    @IsDateString()
    endAt?: string;

    @IsOptional()
    @IsString()
    @Min(2)
    @MaxLength(50)
    q?: string;

    @IsOptional()
    @Transform(array)
    @IsArray()
    @IsIn(vehicleTypeEnum.enumValues, { each: true })
    vehicleType?: string[];

    @IsOptional()
    @Transform(array)
    @IsArray()
    @IsIn(fuelTypeEnum.enumValues, { each: true })
    fuelType?: string[];

    @IsOptional()
    @Transform(array)
    @IsArray()
    @IsIn(transmissionEnum.enumValues, { each: true })
    transmission?: string[];

    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsNumber()
    @Min(0)
    minPrice?: number;

    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsNumber()
    @Min(0)
    maxPrice?: number;

    @IsOptional()
    @IsIn(['distance_asc', 'price_asc', 'price_desc', 'newest', 'rating_desc'])
    sort?: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    cursor?: string;

    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsNumber()
    @Min(1)
    @Max(50)
    limit?: number;
}
