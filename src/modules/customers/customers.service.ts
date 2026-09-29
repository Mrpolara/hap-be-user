// src/modules/customers/customers.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import type { Customer, NewCustomer } from '@/database/types';
import { UsersService } from '@/modules/users/users.service';

import { CustomersRepository } from './customers.repository';

interface UpdateCustomerProfileData {
    firstName?: string;
    lastName?: string;
}

/**
 * Provides business logic for customer profiles.
 *
 * Coordinates customer profile operations and delegates persistence
 * to the customer repository.
 */
@Injectable()
export class CustomersService {
    constructor(
        private readonly customersRepository: CustomersRepository,
        private readonly usersService: UsersService,
    ) {}

    /**
     * Finds a customer by customer profile ID.
     *
     * @param customerId Customer profile ID.
     * @returns The customer profile when found, otherwise undefined.
     */
    async findById(customerId: string): Promise<Customer | undefined> {
        return this.customersRepository.findById(customerId);
    }

    /**
     * Finds a customer by the associated user ID.
     *
     * @param userId User ID associated with the customer profile.
     * @returns The customer profile when found, otherwise undefined.
     */
    async findByUserId(userId: string): Promise<Customer | undefined> {
        return this.customersRepository.findByUserId(userId);
    }

    /**
     * Creates a new customer profile.
     *
     * @param data Customer profile data.
     * @returns The newly created customer profile.
     */
    async createCustomer(data: NewCustomer): Promise<Customer> {
        return this.customersRepository.create(data);
    }

    /**
     * Updates the authenticated customer's profile.
     *
     * Profile fields are currently stored on the associated user profile,
     * so the user service performs the actual profile update.
     *
     * @param userId Authenticated user ID.
     * @param data Customer profile fields to update.
     * @returns The updated customer profile.
     * @throws NotFoundException When the customer profile does not exist.
     */
    async updateProfile(
        userId: string,
        data: UpdateCustomerProfileData,
    ): Promise<Customer> {
        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        await this.usersService.updateProfile(userId, data);

        const updatedCustomer =
            await this.customersRepository.findByUserId(userId);

        if (!updatedCustomer) {
            throw new NotFoundException('Customer profile not found');
        }

        return updatedCustomer;
    }
}
