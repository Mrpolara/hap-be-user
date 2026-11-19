import {
    FirebaseStorageService,
    type UserUploadPurpose,
} from '@/integrations/firebase/firebase-storage.service';
// src/modules/users/users.service.ts

import { Injectable } from '@nestjs/common';

import { NotFoundError } from '@/common/exceptions/domain.exception';

import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';
import { UsersRepository } from './users.repository';
import { UsersDocumentsService } from './users-documents/users-documents.service';

import type { User } from '@/database/types';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';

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
    constructor(
        private readonly usersRepository: UsersRepository,
        private readonly storage: FirebaseStorageService,
        private readonly usersDocumentsService: UsersDocumentsService,
    ) {}

    issueUpload(
        userId: string,
        purpose: UserUploadPurpose,
        contentType: string,
    ) {
        return this.storage.issueUpload(userId, purpose, contentType);
    }

    async toResponse(user: User): Promise<AuthUserResponseDto> {
        return AuthUserResponseDto.from(
            user,
            user.profilePicture
                ? await this.storage.signedRead(
                      user.id,
                      user.profilePicture,
                      'profile',
                  )
                : null,
        );
    }

    async getProfile(userId: string) {
        const user = await this.findById(userId);
        if (!user || user.deletedAt) throw new NotFoundError('User not found');
        return {
            user: await this.toResponse(user),
            roles: await this.findRoles(userId),
            isOnboarded: Boolean(user.firstName),
            documents:
                await this.usersDocumentsService.findSummaryByUserId(userId),
        };
    }

    async findRoles(userId: string, db?: DrizzleDbOrTx) {
        return this.usersRepository.findRoles(userId, db);
    }

    async isSuspended(userId: string, db?: DrizzleDbOrTx): Promise<boolean> {
        return this.usersRepository.isSuspended(userId, db);
    }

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
    async findById(
        userId: string,
        db?: DrizzleDbOrTx,
    ): Promise<User | undefined> {
        return this.usersRepository.findById(userId, db);
    }

    /**
     * Creates a new user.
     *
     * @param data Initial user information.
     * @returns The newly created user.
     */
    async createUser(data: {
        language: string | null;
        phoneE164?: string | null;
        email?: string | null;
    }): Promise<User> {
        return this.usersRepository.createUser(data);
    }

    /**
     * Finds an existing user by phone number or creates a new user.
     *
     * The operation can execute inside a database transaction so user
     * provisioning remains atomic with related profile creation.
     *
     * @param phone Normalized phone information.
     * @param db Database connection or transaction to use.
     * @returns The existing or newly created user.
     */
    async findOrCreateByPhone(
        phone: PhoneIdentity,
        db?: DrizzleDbOrTx,
    ): Promise<{ user: User; created: boolean }> {
        return this.usersRepository.findOrCreateByPhone(phone, db);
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
        if (data.profilePicture !== undefined) {
            await this.storage.validateObject(
                userId,
                data.profilePicture,
                'profile',
            );
        }
        return this.usersRepository.updateProfile(userId, data);
    }
}
