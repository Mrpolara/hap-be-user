// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';

import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { loggerConfig } from './config/logger.config';
import { AppValidationPipe } from './common/pipes/validation.pipe';
import { envSchema } from './config/env.validation';
import { twilioConfig } from './integrations/twilio/twilio.config';
import { databaseConfig } from './database/database.config';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { OwnerModule } from './modules/owner/owner.module';
import { CustomersModule } from './modules/customers/customers.module';
import { HealthModule } from './health/health.module';

import { customersRoutes } from './routes/customers.routes';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            cache: true,
            load: [databaseConfig, twilioConfig],
            validationSchema: envSchema,
        }),

        LoggerModule.forRootAsync({
            inject: [ConfigService],
            useFactory: loggerConfig,
        }),

        AuthModule,

        CustomersModule,
        customersRoutes,

        OwnerModule,
        UsersModule,
        HealthModule,
    ],

    providers: [
        {
            provide: APP_FILTER,
            useClass: AllExceptionsFilter,
        },
        {
            provide: APP_PIPE,
            useClass: AppValidationPipe,
        },
    ],
})
export class AppModule {}
