// src/modules/users/users.service.ts

import { Inject, Injectable } from '@nestjs/common';
import type { DecodedIdToken } from 'firebase-admin/auth';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import type { AuthProvider, User } from '@/database/types';

import { UserAuthIdentityRepository } from './user-auth-identity.repository';
import { UsersRepository } from './users.repository';

interface PhoneIdentity {
    countryCode: string;
    phoneNumber: string;
    phoneE164: string;
}

@Injectable()
export class UsersService {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,

        private readonly usersRepository: UsersRepository,

        private readonly userAuthIdentityRepository: UserAuthIdentityRepository,
    ) {}

    async findById(userId: string): Promise<User | undefined> {
        return this.usersRepository.findById(userId);
    }

    async createUser(data: {
        language: string | null;
        countryCode?: string | null;
        phoneNumber?: string | null;
        phoneE164?: string | null;
    }): Promise<User> {
        return this.usersRepository.createUser(data);
    }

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
