// src/modules/customers/customers.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import type { Customer, NewCustomer } from '@/database/types';
import { UsersService } from '@/modules/users/users.service';

import { CustomersRepository } from './customers.repository';

interface UpdateCustomerProfileData {
    firstName?: string;
    lastName?: string;
}

@Injectable()
export class CustomersService {
    constructor(
        private readonly customersRepository: CustomersRepository,
        private readonly usersService: UsersService,
    ) {}

    async findById(customerId: string): Promise<Customer | undefined> {
        return this.customersRepository.findById(customerId);
    }

    async findByUserId(userId: string): Promise<Customer | undefined> {
        return this.customersRepository.findByUserId(userId);
    }

    async createCustomer(data: NewCustomer): Promise<Customer> {
        return this.customersRepository.create(data);
    }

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
