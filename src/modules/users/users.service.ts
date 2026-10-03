// src/modules/users/users.service.ts

import { Injectable } from '@nestjs/common';

import type { User } from '@/database/types';

import { UsersRepository } from './users.repository';

/**
 * Represents the phone information used to find or create a user.
 */
interface PhoneIdentity {
    /**
     * Country calling code of the phone number.
     */
    countryCode: string;

    /**
     * Phone number without the country calling code.
     */
    phoneNumber: string;

    /**
     * Phone number in E.164 format.
     */
    phoneE164: string;
}

/**
 * Provides user management operations.
 *
 * Coordinates user persistence and lookup operations.
 */
@Injectable()
export class UsersService {
    constructor(private readonly usersRepository: UsersRepository) {}

    /**
     * Finds a user by their email address.
     *
     * @param email User email address.
     * @returns The matching user, if found.
     */
    async findByEmail(email: string): Promise<User | undefined> {
        return this.usersRepository.findByEmail(email);
    }

    /**
     * Finds a user by their unique identifier.
     *
     * @param userId Unique user identifier.
     * @returns The matching user, if found.
     */
    async findById(userId: string): Promise<User | undefined> {
        return this.usersRepository.findById(userId);
    }

    /**
     * Creates a new user.
     *
     * @param data Initial user information.
     * @returns The newly created user.
     */
    async createUser(data: {
        language: string | null;
        countryCode?: string | null;
        phoneNumber?: string | null;
        phoneE164?: string | null;
        email?: string | null;
    }): Promise<User> {
        return this.usersRepository.createUser(data);
    }

    /**
     * Finds an existing user by phone number or creates a new user.
     *
     * @param phone Normalized phone information.
     * @returns The existing or newly created user.
     */
    async findOrCreateByPhone(phone: PhoneIdentity): Promise<User> {
        const existingUser = await this.usersRepository.findByPhoneE164(
            phone.phoneE164,
        );

        if (existingUser) return existingUser;

        return this.usersRepository.createUser({
            language: null,
            countryCode: phone.countryCode,
            phoneNumber: phone.phoneNumber,
            phoneE164: phone.phoneE164,
        });
    }

    /**
     * Updates the editable profile fields of a user.
     *
     * @param userId Unique user identifier.
     * @param data Profile fields to update.
     * @returns The updated user, if the user exists.
     */
    async updateProfile(
        userId: string,
        data: {
            firstName?: string;
            lastName?: string;
            profilePicture?: string;
            language?: string;
        },
    ): Promise<User | undefined> {
        return this.usersRepository.updateProfile(userId, data);
    }
}
