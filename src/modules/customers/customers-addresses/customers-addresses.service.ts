// src/modules/customers/customers-addresses/customers-addresses.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import type { CustomerAddress, NewCustomerAddress } from '@/database/types';

import { CustomersRepository } from '../customers.repository';

import { CustomersAddressesRepository } from './customers-addresses.repository';

@Injectable()
export class CustomersAddressesService {
    constructor(
        private readonly customersAddressesRepository: CustomersAddressesRepository,
        private readonly customersRepository: CustomersRepository,
    ) {}

    async findByUserId(userId: string): Promise<CustomerAddress[]> {
        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        return this.customersAddressesRepository.findByCustomerId(customer.id);
    }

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
