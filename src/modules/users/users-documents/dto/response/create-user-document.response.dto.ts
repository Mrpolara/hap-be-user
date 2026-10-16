// src/modules/users/users-documents/dto/response/create-user-document.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { UserDocumentDto } from '@/modules/users/users-documents/dto/users-document.dto';

export class CreateUserDocumentResponseDto {
    /**
     * Newly created user document.
     */
    @ApiProperty({
        description: 'Newly created user document.',
        type: () => UserDocumentDto,
    })
    data: UserDocumentDto;
}
