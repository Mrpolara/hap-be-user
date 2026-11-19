import { Injectable } from '@nestjs/common';

import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { NewUserAddress, UserAddress } from '@/database/types';

import type { UserAddressDto } from './dto/users-address.dto';
import { UsersAddressesRepository } from './users-addresses.repository';

/*
 * Maps a stored address to the HTTP body. userId stays in the row and is
 * not part of the response.
 */
export function toUserAddressDto(address: UserAddress): UserAddressDto {
    return {
        id: address.id,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        country: address.country,
        isDefault: address.isDefault,
        createdAt: address.createdAt,
        updatedAt: address.updatedAt,
    };
}

/*
 * Address rules for the authenticated user. Ownership comes from the caller
 * id, not from a client field. The create transaction starts here.
 */
@Injectable()
export class UsersAddressesService {
    constructor(
        private readonly usersAddressesRepository: UsersAddressesRepository,
        private readonly database: DatabaseTransaction,
    ) {}

    /*
     * Lists the caller's addresses. This read does not write retention anchors.
     */
    async findByUserId(userId: string): Promise<UserAddressDto[]> {
        const addresses =
            await this.usersAddressesRepository.findByUserId(userId);
        return addresses.map(toUserAddressDto);
    }

    /*
     * Inserts one address for the caller. The user lock, default swap, and
     * insert commit or roll back together.
     */
    async create(
        userId: string,
        data: Omit<NewUserAddress, 'userId'>,
    ): Promise<UserAddressDto> {
        const address = await this.database.transaction((tx) =>
            this.usersAddressesRepository.create({ ...data, userId }, tx),
        );
        return toUserAddressDto(address);
    }
}
