// src/modules/users/users-documents/dto/user-document.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import type { UserDocument } from '@/database/types';

export class UserDocumentDto {
    /**
     * Unique identifier of the user document.
     */
    @ApiProperty({
        description: 'Unique identifier of the user document.',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    id: UserDocument['id'];

    /**
     * Type of document submitted by the user.
     */
    @ApiProperty({
        description: 'Type of document submitted by the user.',
        example: 'driving_license',
    })
    documentType: UserDocument['documentType'];

    /**
     * Masked document identification number. Digits are not returned.
     */
    @ApiProperty({
        description:
            'Masked document identification number. Digits are replaced and the full number is not returned.',
        example: 'GJ** ***********',
        nullable: true,
    })
    documentNumber: UserDocument['documentNumber'];

    /**
     * Short-lived URL for the uploaded document.
     */
    @ApiProperty({
        description: 'Short-lived URL for the uploaded document.',
        example: 'https://storage.googleapis.com/example/signed-document',
    })
    downloadUrl: string;

    /**
     * Current verification status of the document.
     */
    @ApiProperty({
        description: 'Current verification status of the document.',
        example: 'pending',
    })
    status: UserDocument['status'];

    /**
     * Reason provided when the document is rejected.
     */
    @ApiProperty({
        description: 'Reason provided when the document is rejected.',
        example: 'Document image is not clear.',
        nullable: true,
    })
    rejectionReason: UserDocument['rejectionReason'];

    /**
     * Expiration date of the document.
     */
    @ApiProperty({
        description: 'Expiration date of the document.',
        example: '2030-12-31T00:00:00.000Z',
        nullable: true,
    })
    expiresAt: UserDocument['expiresAt'];

    /**
     * Timestamp when the document was verified.
     */
    @ApiProperty({
        description: 'Timestamp when the document was verified.',
        example: '2026-09-29T10:30:00.000Z',
        nullable: true,
    })
    verifiedAt: UserDocument['verifiedAt'];

    /**
     * Timestamp when the document was reviewed.
     */
    @ApiProperty({
        description: 'Timestamp when the document was reviewed.',
        example: '2026-09-29T10:25:00.000Z',
        nullable: true,
    })
    reviewedAt: UserDocument['reviewedAt'];

    /**
     * Timestamp when the document was created.
     */
    @ApiProperty({
        description: 'Timestamp when the document was created.',
        example: '2026-09-29T10:00:00.000Z',
    })
    createdAt: UserDocument['createdAt'];

    /**
     * Timestamp when the document was last updated.
     */
    @ApiProperty({
        description: 'Timestamp when the document was last updated.',
        example: '2026-09-29T10:30:00.000Z',
    })
    updatedAt: UserDocument['updatedAt'];
}
