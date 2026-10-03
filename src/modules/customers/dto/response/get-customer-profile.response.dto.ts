// src/modules/customers/dto/response/get-customer-profile.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerProfileDto } from '@/modules/customers/dto/customers-profile.dto';
export class GetCustomerProfileResponseDto {
    /**
     * Customer profile data returned by the API.
     */
    @ApiProperty({
        description: 'Customer profile data.',
        type: () => CustomerProfileDto,
    })
    data: CustomerProfileDto;
}
