// src/modules/users/users-addresses/dto/response/create-user-address.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { UserAddressDto } from '@/modules/users/users-addresses/dto/users-address.dto';

export class CreateUserAddressResponseDto {
    /**
     * Newly created user address.
     */
    @ApiProperty({
        description: 'Newly created user address.',
        type: () => UserAddressDto,
    })
    data: UserAddressDto;
}
