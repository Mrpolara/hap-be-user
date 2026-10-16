// src/integrations/firebase/firebase.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';

import { FIREBASE_STORAGE } from './firebase.constants';
import { firebaseConfig } from './firebase.config';

import type { ConfigType } from '@nestjs/config';
import { FirebaseStorageService } from './firebase-storage.service';

/**
 * Provides Firebase Admin integration for the application.
 *
 * Initializes or reuses the Firebase Admin application for private storage.
 */
@Module({
    imports: [ConfigModule.forFeature(firebaseConfig)],
    providers: [
        {
            provide: FIREBASE_STORAGE,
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
                return getStorage(app).bucket(config.storageBucket);
            },
        },
        FirebaseStorageService,
    ],
    exports: [FirebaseStorageService],
})
export class FirebaseModule {}
