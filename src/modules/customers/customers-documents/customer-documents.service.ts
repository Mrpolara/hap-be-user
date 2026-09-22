// src/modules/customers/documents/customer-documents.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import type { CustomerDocument, NewCustomerDocument } from '@/database/types';

import { CustomersRepository } from '../customers.repository';

import { CustomerDocumentsRepository } from './customer-documents.repository';

@Injectable()
export class CustomerDocumentsService {
    constructor(
        private readonly customerDocumentsRepository: CustomerDocumentsRepository,
        private readonly customersRepository: CustomersRepository,
    ) {}

    async findByUserId(userId: string): Promise<CustomerDocument[]> {
        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        return this.customerDocumentsRepository.findByCustomerId(customer.id);
    }

    async create(
        userId: string,
        data: Omit<NewCustomerDocument, 'customerId'>,
    ): Promise<CustomerDocument> {
        const customer = await this.customersRepository.findByUserId(userId);
        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }
        return this.customerDocumentsRepository.create({
            ...data,
            customerId: customer.id,
        });
    }
}
