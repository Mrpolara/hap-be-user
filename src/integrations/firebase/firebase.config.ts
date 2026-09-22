// src/integrations/firebase/firebase.config.ts

import { registerAs } from '@nestjs/config';

export const firebaseConfig = registerAs('firebase', () => ({
    projectId: process.env.FIREBASE_PROJECT_ID, // hap-rents
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
}));
