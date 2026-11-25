import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateVehicleAvailabilityBlockRequestDto {
    @ApiProperty({ format: 'date-time' }) @IsDateString() startsAt: string;
    @ApiProperty({ format: 'date-time' }) @IsDateString() endsAt: string;
    @ApiPropertyOptional({ maxLength: 500 })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    reason?: string;
}
