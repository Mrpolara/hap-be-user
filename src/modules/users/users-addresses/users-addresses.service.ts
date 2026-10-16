// src/modules/users/users-addresses/users-addresses.service.ts

import { Injectable } from '@nestjs/common';

import type { UserAddress, NewUserAddress } from '@/database/types';

import { UsersAddressesRepository } from './users-addresses.repository';

/**
 * Provides business logic for managing user addresses.
 *
 * Resolves the authenticated user to a user profile before
 * performing address operations.
 */
@Injectable()
export class UsersAddressesService {
    constructor(
        private readonly usersAddressesRepository: UsersAddressesRepository,
    ) {}

    /**
     * Retrieves all addresses belonging to the authenticated user.
     *
     * @param userId Authenticated user ID.
     * @returns All addresses associated with the user.
     * @throws NotFoundException When the user profile does not exist.
     */
    async findByUserId(userId: string): Promise<UserAddress[]> {
        return this.usersAddressesRepository.findByUserId(userId);
    }

    /**
     * Creates a new address for the authenticated user.
     *
     * The user ID is resolved internally from the authenticated user.
     *
     * @param userId Authenticated user ID.
     * @param data Address data without the user ID.
     * @returns The newly created user address.
     * @throws NotFoundException When the user profile does not exist.
     */
    async create(
        userId: string,
        data: Omit<NewUserAddress, 'userId'>,
    ): Promise<UserAddress> {
        return this.usersAddressesRepository.create({
            ...data,
            userId: userId,
        });
    }
}
