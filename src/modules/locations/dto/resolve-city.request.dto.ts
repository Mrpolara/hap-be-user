import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ResolveCityRequestDto {
    @ApiProperty({ example: 'IN', minLength: 2, maxLength: 2 })
    @IsString()
    @Matches(/^[A-Za-z]{2}$/)
    countryCode!: string;

    @ApiProperty({ example: 'GJ', maxLength: 10 })
    @IsString()
    @Matches(/^[A-Za-z0-9]{1,10}$/)
    stateCode!: string;

    @ApiProperty({ example: 'Ahmedabad', maxLength: 100 })
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    city!: string;
}
