// src/modules/customers/dto/response/create-customers-profile.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerProfileDto } from '@/modules/customers/dto/customers-profile.dto';

export class CreateCustomerProfileResponseDto {
    /**
     * Newly created customer profile.
     */
    @ApiProperty({
        description: 'Newly created customer profile.',
        type: () => CustomerProfileDto,
    })
    data: CustomerProfileDto;
}
