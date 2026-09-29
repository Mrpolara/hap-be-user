// src/modules/customers/documents/customer-documents.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import type { CustomerDocument, NewCustomerDocument } from '@/database/types';

import { CustomersRepository } from '../customers.repository';

import { CustomerDocumentsRepository } from './customer-documents.repository';

/**
 * Provides business logic for managing customer documents.
 *
 * Resolves the authenticated user to a customer profile before
 * performing document operations.
 */
@Injectable()
export class CustomerDocumentsService {
    constructor(
        private readonly customerDocumentsRepository: CustomerDocumentsRepository,
        private readonly customersRepository: CustomersRepository,
    ) {}

    /**
     * Retrieves all documents belonging to the authenticated customer.
     *
     * @param userId Authenticated user ID.
     * @returns All documents associated with the customer.
     * @throws NotFoundException When the customer profile does not exist.
     */
    async findByUserId(userId: string): Promise<CustomerDocument[]> {
        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        return this.customerDocumentsRepository.findByCustomerId(customer.id);
    }

    /**
     * Creates a new document for the authenticated customer.
     *
     * The customer ID is resolved internally from the authenticated user.
     *
     * @param userId Authenticated user ID.
     * @param data Document data without the customer ID.
     * @returns The newly created customer document.
     * @throws NotFoundException When the customer profile does not exist.
     */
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
