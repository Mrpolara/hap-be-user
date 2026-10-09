// src/modules/customers/customers-documents/customers-documents.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import { CustomersRepository } from '@/modules/customers/customers.repository';

import { CustomersDocumentsRepository } from './customers-documents.repository';

import type { CustomerDocument, NewCustomerDocument } from '@/database/types';

/**
 * Provides business logic for managing customer documents.
 *
 * Resolves the authenticated user to a customer profile before
 * performing document operations.
 */
@Injectable()
export class CustomersDocumentsService {
    constructor(
        private readonly customersDocumentsRepository: CustomersDocumentsRepository,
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

        if (!customer)
            throw new NotFoundException('Customer profile not found');

        return this.customersDocumentsRepository.findByCustomerId(customer.id);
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

        if (!customer)
            throw new NotFoundException('Customer profile not found');

        return this.customersDocumentsRepository.create({
            ...data,
            customerId: customer.id,
        });
    }
}
