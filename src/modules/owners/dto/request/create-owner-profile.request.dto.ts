import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateOwnerProfileRequestDto {
    @ApiProperty({ example: 'Vaidik Rentals', maxLength: 150 })
    @IsString()
    @MinLength(1)
    @MaxLength(150)
    displayName: string;
}
