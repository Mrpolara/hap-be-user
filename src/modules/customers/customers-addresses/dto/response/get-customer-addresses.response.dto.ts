// src/modules/customers/customers-addresses/dto/response/get-customer-addresses.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerAddressDto } from '@/modules/customers/customers-addresses/dto/customers-address.dto';

export class GetCustomerAddressesResponseDto {
    /**
     * List of addresses belonging to the authenticated customer.
     */
    @ApiProperty({
        description: 'List of customer addresses.',
        type: () => [CustomerAddressDto],
    })
    data: CustomerAddressDto[];
}
