// src/modules/customers/customers-bookings/customers-bookings.service.ts

import { Injectable } from '@nestjs/common';

import type { Booking } from '@/database/types';

import { CustomersBookingsRepository } from './customers-bookings.repository';

/**
 * Provides business logic for retrieving customer bookings.
 *
 * Resolves the authenticated user to a customer profile before
 * retrieving the customer's bookings.
 */
@Injectable()
export class CustomersBookingsService {
    constructor(
        private readonly customersBookingsRepository: CustomersBookingsRepository,
    ) {}

    /**
     * Retrieves all bookings belonging to the authenticated customer.
     *
     * @param userId Authenticated user ID.
     * @returns All bookings associated with the customer.
     * @throws NotFoundException When the customer profile does not exist.
     */
    async findByUserId(userId: string): Promise<Booking[]> {
        return this.customersBookingsRepository.findByCustomerId(userId);
    }
}
