// src/modules/users/users-addresses/dto/response/get-user-addresses.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { UserAddressDto } from '@/modules/users/users-addresses/dto/users-address.dto';

export class GetUserAddressesResponseDto {
    /**
     * List of addresses belonging to the authenticated user.
     */
    @ApiProperty({
        description: 'List of user addresses.',
        type: () => [UserAddressDto],
    })
    data: UserAddressDto[];
}
