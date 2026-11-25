import { ApiHideProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsEmpty,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';

import { AtLeastOneField } from '@/common/validators/at-least-one-field.validator';

export class UpdateOwnerProfileRequestDto {
    @ApiHideProperty()
    @IsEmpty()
    @AtLeastOneField(['displayName'])
    private readonly _profile?: never;

    @ApiPropertyOptional({ example: 'Vaidik Rentals', maxLength: 150 })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(150)
    displayName?: string;
}
