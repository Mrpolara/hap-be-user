import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/*
 * Create a master_features catalog row. Name is unique case-insensitively.
 * No price / add-on pricing — product pricing is out of scope.
 */
export class CreateAdminFeatureRequestDto {
    @ApiProperty({ minLength: 1, maxLength: 100 })
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    name!: string;

    @ApiPropertyOptional({ maxLength: 500 })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    description?: string;
}
