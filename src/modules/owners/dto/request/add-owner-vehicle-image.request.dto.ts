import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';

export class AddOwnerVehicleImageRequestDto {
    @ApiProperty({ maxLength: 500 })
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    storageKey: string;
    @ApiPropertyOptional() @IsOptional() @IsBoolean() isPrimary?: boolean;
}
