import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, MaxLength } from 'class-validator';
import type { UserUploadPurpose } from '@/integrations/firebase/firebase-storage.service';

export class CreateUserUploadRequestDto {
    @ApiProperty({ enum: ['document', 'profile'] })
    @IsIn(['document', 'profile'])
    purpose: UserUploadPurpose;

    @ApiProperty({ example: 'image/jpeg', maxLength: 100 })
    @IsString()
    @MaxLength(100)
    contentType: string;
}
