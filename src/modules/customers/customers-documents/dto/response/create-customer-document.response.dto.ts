// src/modules/customers/customers-documents/dto/response/create-customer-document.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerDocumentDto } from '@/modules/customers/customers-documents/dto/customers-document.dto';

export class CreateCustomerDocumentResponseDto {
    /**
     * Newly created customer document.
     */
    @ApiProperty({
        description: 'Newly created customer document.',
        type: () => CustomerDocumentDto,
    })
    data: CustomerDocumentDto;
}
