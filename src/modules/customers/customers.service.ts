// src/modules/customers/customers.service.ts

import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import type { Customer } from '@/database/types';
import { UsersService } from '@/modules/users/users.service';

import { CustomersRepository } from './customers.repository';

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
     * Retrieves the complete authenticated customer's profile.
     *
     * Includes both the associated user profile and customer-specific
     * profile information.
     *
     * @param userId Authenticated user ID.
     * @returns The combined user and customer profile.
     * @throws NotFoundException When the customer profile does not exist.
     */
    async getProfile(userId: string) {
        const profile =
            await this.customersRepository.findProfileByUserId(userId);

        if (!profile) throw new NotFoundException('Customer profile not found');

        return {
            user: {
                firstName: profile.user.firstName,
                lastName: profile.user.lastName,
                profilePicture: profile.user.profilePicture,
                phoneNumber: profile.user.phoneNumber,
                e164PhoneNumber: profile.user.phoneE164,
                countryCode: profile.user.countryCode,
                email: profile.user.email,
                language: profile.user.language,
            },

            customerProfile: {
                customerStatus: profile.accountStatus,

                remainingVerification: [],
                completedVerification: [],

                kyc: {
                    kycStatus: profile.kycStatus,
                    documents: profile.documents,
                },
            },
        };
    }

    /**
     * Creates a customer profile for the authenticated user.
     *
     * @param userId Authenticated user ID.
     * @returns The newly created customer profile.
     * @throws ConflictException When the user already has a customer profile.
     */
    async createProfile(userId: string) {
        const existingProfile =
            await this.customersRepository.findProfileByUserId(userId);

        if (existingProfile)
            throw new ConflictException('Customer profile already exists');

        return this.customersRepository.createProfile(userId);
    }

    /**
     * Updates the editable profile fields of the authenticated customer.
     *
     * Only common user profile information is updated. Customer account
     * status, KYC information, documents, phone number, and email address
     * are managed separately.
     *
     * @param userId Authenticated user ID.
     * @param data Editable profile fields.
     * @returns The updated user profile.
     * @throws NotFoundException When the customer profile does not exist.
     * @throws BadRequestException When no profile fields are provided.
     */
    async updateProfile(
        userId: string,
        data: {
            firstName?: string;
            lastName?: string;
            profilePicture?: string;
            language?: string;
        },
    ) {
        const hasUpdate = Object.values(data).some(
            (value) => value !== undefined,
        );

        if (!hasUpdate) {
            throw new BadRequestException(
                'At least one profile field must be provided',
            );
        }

        const customer = await this.customersRepository.findByUserId(userId);

        if (!customer) {
            throw new NotFoundException('Customer profile not found');
        }

        const user = await this.usersService.updateProfile(userId, data);

        if (!user) {
            throw new NotFoundException('User not found');
        }

        return user;
    }
}
