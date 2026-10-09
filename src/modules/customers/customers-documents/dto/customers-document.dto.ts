// src/modules/customers/customers-documents/dto/customer-document.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import type { CustomerDocument } from '@/database/types';

export class CustomerDocumentDto {
    /**
     * Unique identifier of the customer document.
     */
    @ApiProperty({
        description: 'Unique identifier of the customer document.',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    id: CustomerDocument['id'];

    /**
     * Type of document submitted by the customer.
     */
    @ApiProperty({
        description: 'Type of document submitted by the customer.',
        example: 'driving_license',
    })
    documentType: CustomerDocument['documentType'];

    /**
     * Document identification number, when applicable.
     */
    @ApiProperty({
        description: 'Document identification number, when applicable.',
        example: 'GJ01 20250012345',
        nullable: true,
    })
    documentNumber: CustomerDocument['documentNumber'];

    /**
     * Storage key of the uploaded document.
     */
    @ApiProperty({
        description: 'Storage key of the uploaded document.',
        example: 'customers/documents/customer-123/driving-license-front.jpg',
    })
    storageKey: CustomerDocument['storageKey'];

    /**
     * Current verification status of the document.
     */
    @ApiProperty({
        description: 'Current verification status of the document.',
        example: 'pending',
    })
    status: CustomerDocument['status'];

    /**
     * Reason provided when the document is rejected.
     */
    @ApiProperty({
        description: 'Reason provided when the document is rejected.',
        example: 'Document image is not clear.',
        nullable: true,
    })
    rejectionReason: CustomerDocument['rejectionReason'];

    /**
     * Expiration date of the document.
     */
    @ApiProperty({
        description: 'Expiration date of the document.',
        example: '2030-12-31T00:00:00.000Z',
        nullable: true,
    })
    expiresAt: CustomerDocument['expiresAt'];

    /**
     * Timestamp when the document was verified.
     */
    @ApiProperty({
        description: 'Timestamp when the document was verified.',
        example: '2026-09-29T10:30:00.000Z',
        nullable: true,
    })
    verifiedAt: CustomerDocument['verifiedAt'];

    /**
     * Timestamp when the document was reviewed.
     */
    @ApiProperty({
        description: 'Timestamp when the document was reviewed.',
        example: '2026-09-29T10:25:00.000Z',
        nullable: true,
    })
    reviewedAt: CustomerDocument['reviewedAt'];

    /**
     * Timestamp when the document was created.
     */
    @ApiProperty({
        description: 'Timestamp when the document was created.',
        example: '2026-09-29T10:00:00.000Z',
    })
    createdAt: CustomerDocument['createdAt'];

    /**
     * Timestamp when the document was last updated.
     */
    @ApiProperty({
        description: 'Timestamp when the document was last updated.',
        example: '2026-09-29T10:30:00.000Z',
    })
    updatedAt: CustomerDocument['updatedAt'];
}
