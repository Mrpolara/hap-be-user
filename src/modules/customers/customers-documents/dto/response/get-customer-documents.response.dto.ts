// src/modules/customers/customers-documents/dto/response/get-customer-documents.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerDocumentDto } from '@/modules/customers/customers-documents/dto/customers-document.dto';

export class GetCustomerDocumentsResponseDto {
    /**
     * List of documents belonging to the authenticated customer.
     */
    @ApiProperty({
        description: 'List of customer documents.',
        type: () => [CustomerDocumentDto],
    })
    data: CustomerDocumentDto[];
}
