import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, MaxLength } from 'class-validator';

export class CreateOwnerVehicleUploadRequestDto {
    @ApiProperty({ enum: ['image', 'document'] })
    @IsIn(['image', 'document'])
    purpose: 'image' | 'document';

    @ApiProperty({ example: 'image/jpeg', maxLength: 100 })
    @IsString()
    @MaxLength(100)
    contentType: string;
}
