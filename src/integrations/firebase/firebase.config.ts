// src/integrations/firebase/firebase.config.ts

import { registerAs } from '@nestjs/config';

/**
 * Registers Firebase configuration for the application.
 *
 * Firebase Admin credentials are loaded from environment variables and
 * exposed through the NestJS configuration system.
 */
export const firebaseConfig = registerAs('firebase', () => ({
    /**
     * Firebase project identifier.
     */
    projectId: process.env.FIREBASE_PROJECT_ID,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,

    /**
     * Firebase service account client email.
     */
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,

    /**
     * Firebase service account private key.
     *
     * Escaped newline characters from environment variables are converted
     * back to actual newline characters for Firebase Admin authentication.
     */
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
}));
