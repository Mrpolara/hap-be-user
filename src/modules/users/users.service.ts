// src/modules/users/users.service.ts

import { Inject, Injectable } from '@nestjs/common';
import type { DecodedIdToken } from 'firebase-admin/auth';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import type { AuthProvider, User } from '@/database/types';

import { UserAuthIdentityRepository } from './user-auth-identity.repository';
import { UsersRepository } from './users.repository';

/**
 * Represents the phone identity information used to find or create a user.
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
 * Provides user management and authentication identity operations.
 *
 * Coordinates user persistence with authentication identities and ensures
 * user creation and identity creation are handled atomically when required.
 */
@Injectable()
export class UsersService {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,

        private readonly usersRepository: UsersRepository,

        private readonly userAuthIdentityRepository: UserAuthIdentityRepository,
    ) {}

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
     * Creates a new user without creating an authentication identity.
     *
     * @param data Initial user information.
     * @returns The newly created user.
     */
    async createUser(data: {
        language: string | null;
        countryCode?: string | null;
        phoneNumber?: string | null;
        phoneE164?: string | null;
    }): Promise<User> {
        return this.usersRepository.createUser(data);
    }

    /**
     * Finds an existing user by phone authentication identity or creates
     * a new user and corresponding phone identity when none exists.
     *
     * User and authentication identity creation are performed within the
     * same database transaction.
     *
     * @param phone Normalized phone identity information.
     * @returns The existing or newly created user.
     * @throws Error When an existing authentication identity references
     * a user that cannot be found.
     */
    async findOrCreateByPhone(phone: PhoneIdentity): Promise<User> {
        const provider: AuthProvider = 'phone';

        const existingIdentity =
            await this.userAuthIdentityRepository.findByProviderSubject(
                provider,
                phone.phoneE164,
            );

        if (existingIdentity) {
            const user = await this.usersRepository.findById(
                existingIdentity.userId,
            );

            if (!user) {
                throw new Error('Auth identity references a missing user');
            }

            return user;
        }

        return this.db.transaction(async (tx) => {
            const user = await this.usersRepository.createUser(
                {
                    language: null,
                    countryCode: phone.countryCode,
                    phoneNumber: phone.phoneNumber,
                    phoneE164: phone.phoneE164,
                },
                tx,
            );

            await this.userAuthIdentityRepository.create(
                {
                    userId: user.id,
                    provider,
                    providerSubject: phone.phoneE164,
                    identifier: phone.phoneE164,
                    verifiedAt: new Date(),
                },
                tx,
            );

            return user;
        });
    }

    /**
     * Finds an existing user by Firebase authentication identity or creates
     * a new user and corresponding authentication identity when none exists.
     *
     * User and authentication identity creation are performed within the
     * same database transaction.
     *
     * @param firebaseUser Decoded Firebase ID token containing the user's
     * authentication identity.
     * @returns The existing or newly created user.
     * @throws Error When an existing authentication identity references
     * a user that cannot be found.
     * @throws Error When the Firebase authentication provider is unsupported.
     */
    async findOrCreateByFirebaseIdentity(
        firebaseUser: DecodedIdToken,
    ): Promise<User> {
        const provider = this.resolveFirebaseProvider(
            firebaseUser.firebase.sign_in_provider,
        );

        const existingIdentity =
            await this.userAuthIdentityRepository.findByProviderSubject(
                provider,
                firebaseUser.uid,
            );

        if (existingIdentity) {
            const user = await this.usersRepository.findById(
                existingIdentity.userId,
            );

            if (!user) {
                throw new Error('Auth identity references a missing user');
            }

            return user;
        }

        return this.db.transaction(async (tx) => {
            const user = await this.usersRepository.createUser(
                {
                    language: null,
                },
                tx,
            );

            await this.userAuthIdentityRepository.create(
                {
                    userId: user.id,
                    provider,
                    providerSubject: firebaseUser.uid,
                    identifier: firebaseUser.email ?? firebaseUser.uid,
                    verifiedAt: new Date(),
                },
                tx,
            );

            return user;
        });
    }

    /**
     * Maps a Firebase sign-in provider identifier to the application's
     * authentication provider type.
     *
     * @param provider Firebase sign-in provider identifier.
     * @returns The corresponding application authentication provider.
     * @throws Error When the Firebase provider is not supported.
     */
    private resolveFirebaseProvider(provider: string): AuthProvider {
        switch (provider) {
            case 'google.com':
                return 'google';

            case 'apple.com':
                return 'apple';

            case 'facebook.com':
                return 'facebook';

            case 'microsoft.com':
                return 'microsoft';

            default:
                throw new Error(
                    `Unsupported Firebase authentication provider: ${provider}`,
                );
        }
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
        },
    ): Promise<User | undefined> {
        return this.usersRepository.updateProfile(userId, data);
    }
}
