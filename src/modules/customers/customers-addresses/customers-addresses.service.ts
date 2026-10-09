// src/modules/customers/customers-addresses/customers-addresses.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import type { CustomerAddress, NewCustomerAddress } from '@/database/types';

import { CustomersRepository } from '@/modules/customers/customers.repository';

import { CustomersAddressesRepository } from './customers-addresses.repository';

/**
 * Provides business logic for managing customer addresses.
 *
 * Resolves the authenticated user to a customer profile before
 * performing address operations.
 */
@Injectable()
export class CustomersAddressesService {
    constructor(
        private readonly customersAddressesRepository: CustomersAddressesRepository,
        private readonly customersRepository: CustomersRepository,
    ) {}

    /**
     * Retrieves all addresses belonging to the authenticated customer.
     *
     * @param userId Authenticated user ID.
     * @returns All addresses associated with the customer.
     * @throws NotFoundException When the customer profile does not exist.
     */
    async findByUserId(userId: string): Promise<CustomerAddress[]> {
        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        return this.customersAddressesRepository.findByCustomerId(customer.id);
    }

    /**
     * Creates a new address for the authenticated customer.
     *
     * The customer ID is resolved internally from the authenticated user.
     *
     * @param userId Authenticated user ID.
     * @param data Address data without the customer ID.
     * @returns The newly created customer address.
     * @throws NotFoundException When the customer profile does not exist.
     */
    async create(
        userId: string,
        data: Omit<NewCustomerAddress, 'customerId'>,
    ): Promise<CustomerAddress> {
        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        return this.customersAddressesRepository.create({
            ...data,
            customerId: customer.id,
        });
    }
}
