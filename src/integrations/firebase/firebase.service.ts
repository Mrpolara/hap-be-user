// src/integrations/firebase/firebase.service.ts

import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import { FIREBASE_AUTH } from './firebase.constants';

import type { Auth, DecodedIdToken } from 'firebase-admin/auth';

/**
 * Provides Firebase Authentication operations.
 *
 * Handles Firebase ID token verification and translates known Firebase
 * authentication errors into appropriate application-level exceptions.
 */
@Injectable()
export class FirebaseService {
    constructor(
        @Inject(FIREBASE_AUTH)
        private readonly auth: Auth,

        @InjectPinoLogger(FirebaseService.name)
        private readonly logger: PinoLogger,
    ) {}

    /**
     * Verifies a Firebase ID token.
     *
     * Known Firebase token errors are translated into unauthorized
     * exceptions with safe client-facing messages.
     *
     * @param idToken Firebase ID token supplied by the caller.
     * @returns Decoded and verified Firebase ID token claims.
     * @throws UnauthorizedException When the token is expired, revoked,
     * invalid, or otherwise cannot be authenticated.
     */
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

    /**
     * Extracts the Firebase error code from an unknown error value.
     *
     * The runtime check ensures that arbitrary thrown values are handled
     * safely without assuming a specific error structure.
     *
     * @param error Unknown value thrown by Firebase.
     * @returns Firebase error code when available, otherwise undefined.
     */
    private getFirebaseErrorCode(error: unknown): string | undefined {
        if (typeof error !== 'object' || error === null || !('code' in error))
            return undefined;

        const code = error.code;

        return typeof code === 'string' ? code : undefined;
    }
}
