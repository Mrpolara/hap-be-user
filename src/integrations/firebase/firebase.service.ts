// src/integrations/firebase/firebase.service.ts

import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import { FIREBASE_AUTH } from './firebase.constants';

import type { Auth, DecodedIdToken } from 'firebase-admin/auth';

@Injectable()
export class FirebaseService {
    constructor(
        @Inject(FIREBASE_AUTH)
        private readonly auth: Auth,

        @InjectPinoLogger(FirebaseService.name)
        private readonly logger: PinoLogger,
    ) {}

    async verifyIdToken(idToken: string): Promise<DecodedIdToken> {
        try {
            return await this.auth.verifyIdToken(idToken);
        } catch (error: unknown) {
            this.logger.error(
                { err: error },
                'Firebase ID token verification failed',
            );

            switch (this.getFirebaseErrorCode(error)) {
                case 'auth/id-token-expired':
                    throw new UnauthorizedException(
                        'Firebase ID token has expired',
                    );

                case 'auth/id-token-revoked':
                    throw new UnauthorizedException(
                        'Firebase ID token has been revoked',
                    );

                case 'auth/invalid-id-token':
                    throw new UnauthorizedException(
                        'Invalid Firebase ID token',
                    );

                default:
                    throw new UnauthorizedException('Authentication failed');
            }
        }
    }

    private getFirebaseErrorCode(error: unknown): string | undefined {
        if (typeof error !== 'object' || error === null || !('code' in error))
            return undefined;

        const code = error.code;

        return typeof code === 'string' ? code : undefined;
    }
}
