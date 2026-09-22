// src/modules/customers/customers-bookings/customers-bookings.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';

import type { Booking } from '@/database/types';

import { CustomersRepository } from '../customers.repository';

import { CustomersBookingsRepository } from './customers-bookings.repository';

@Injectable()
export class CustomersBookingsService {
    constructor(
        private readonly customersBookingsRepository: CustomersBookingsRepository,
        private readonly customersRepository: CustomersRepository,
    ) {}

    async findByUserId(userId: string): Promise<Booking[]> {
        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        return this.customersBookingsRepository.findByCustomerId(customer.id);
    }
}
