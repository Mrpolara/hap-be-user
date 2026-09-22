// src/integrations/firebase/firebase.module.ts

import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

import { firebaseConfig } from './firebase.config';
import { FirebaseService } from './firebase.service';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { FIREBASE_AUTH } from './firebase.constants';

@Module({
    imports: [ConfigModule.forFeature(firebaseConfig)],
    providers: [
        {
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
export class FirebaseModule implements OnModuleInit {
    constructor(
        @InjectPinoLogger(FirebaseModule.name)
        private readonly logger: PinoLogger,
    ) {}

    onModuleInit() {
        this.logger.info('Firebase connected successfully...');
    }
}
