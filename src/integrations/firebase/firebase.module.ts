// src/integrations/firebase/firebase.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

import { FIREBASE_AUTH } from './firebase.constants';
import { firebaseConfig } from './firebase.config';
import { FirebaseService } from './firebase.service';

import type { ConfigType } from '@nestjs/config';

/**
 * Provides Firebase Admin integration for the application.
 *
 * Initializes or reuses the Firebase Admin application and exposes
 * the Firebase Authentication service through the FirebaseService.
 */
@Module({
    imports: [ConfigModule.forFeature(firebaseConfig)],
    providers: [
        {
            /**
             * Creates the Firebase Admin Authentication instance.
             *
             * An existing Firebase Admin application is reused when one
             * has already been initialized; otherwise, a new application
             * is initialized using the configured service account.
             */
            provide: FIREBASE_AUTH,
            inject: [firebaseConfig.KEY],
            useFactory: (config: ConfigType<typeof firebaseConfig>) => {
                const app =
                    getApps().length > 0
                        ? getApps()[0]
                        : initializeApp({
                              credential: cert({
                                  projectId: config.projectId,
                                  clientEmail: config.clientEmail,
                                  privateKey: config.privateKey,
                              }),
                          });

                return getAuth(app);
            },
        },
        FirebaseService,
    ],
    exports: [FirebaseService],
})
export class FirebaseModule {}
