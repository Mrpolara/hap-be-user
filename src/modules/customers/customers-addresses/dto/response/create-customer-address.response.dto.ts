// src/modules/customers/customers-addresses/dto/response/create-customer-address.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerAddressDto } from '@/modules/customers/customers-addresses/dto/customers-address.dto';

export class CreateCustomerAddressResponseDto {
    /**
     * Newly created customer address.
     */
    @ApiProperty({
        description: 'Newly created customer address.',
        type: () => CustomerAddressDto,
    })
    data: CustomerAddressDto;
}
