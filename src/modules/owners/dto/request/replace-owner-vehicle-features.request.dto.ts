import { ApiProperty } from '@nestjs/swagger';
import {
    IsArray,
    IsBoolean,
    IsInt,
    IsNumberString,
    IsUUID,
    Min,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class OwnerVehicleFeatureRequestDto {
    @ApiProperty() @IsUUID() extraFeatureId: string;
    @ApiProperty() @IsNumberString() price: string;
    @ApiProperty() @IsInt() @Min(1) maxQuantity: number;
    @ApiProperty() @IsBoolean() isAvailable: boolean;
    @ApiProperty() @IsBoolean() isMandatory: boolean;
}

export class ReplaceOwnerVehicleFeaturesRequestDto {
    @ApiProperty({ type: OwnerVehicleFeatureRequestDto, isArray: true })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => OwnerVehicleFeatureRequestDto)
    features: OwnerVehicleFeatureRequestDto[];
}
