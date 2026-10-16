// src/modules/users/users-documents/dto/response/get-user-documents.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { UserDocumentDto } from '@/modules/users/users-documents/dto/users-document.dto';

export class GetUserDocumentsResponseDto {
    /**
     * List of documents belonging to the authenticated user.
     */
    @ApiProperty({
        description: 'List of user documents.',
        type: () => [UserDocumentDto],
    })
    data: UserDocumentDto[];
}
