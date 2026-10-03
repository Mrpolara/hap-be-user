// src/modules/customers/dto/response/update-customer-profile.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerProfileDto } from '@/modules/customers/dto/customers-profile.dto';

export class UpdateCustomerProfileResponseDto {
    /**
     * Updated customer profile data returned by the API.
     */
    @ApiProperty({
        description: 'Updated customer profile data.',
        type: () => CustomerProfileDto,
    })
    data: CustomerProfileDto;
}
