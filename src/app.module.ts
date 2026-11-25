/*
 * Application graph. The global exception filter and validation pipe are
 * registered here so every feature module inherits the same HTTP envelope.
 */
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';

import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { loggerConfig } from './config/logger.config';
import { AppValidationPipe } from './common/pipes/validation.pipe';
import { validateEnvironment } from './config/env.validation';
import { twilioConfig } from './integrations/twilio/twilio.config';
import { databaseConfig } from './database/database.config';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { OwnersModule } from './modules/owners/owners.module';
import { CustomersModule } from './modules/customers/customers.module';
import { HealthModule } from './health/health.module';

import { customersRoutes } from './routes/customers.routes';
import { AdminModule } from './modules/admin/admin.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { PayoutsModule } from './modules/payouts/payouts.module';
import { FavoritesModule } from './modules/favorites/favorites.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { LocationsModule } from './modules/locations/locations.module';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            cache: true,
            load: [databaseConfig, twilioConfig],
            validate: validateEnvironment,
        }),

        LoggerModule.forRootAsync({
            inject: [ConfigService],
            useFactory: loggerConfig,
        }),

        AuthModule,

        CustomersModule,
        customersRoutes,

        OwnersModule,

        UsersModule,
        HealthModule,
        AdminModule,
        VehiclesModule,
        BookingsModule,
        PaymentsModule,
        DisputesModule,
        PayoutsModule,
        FavoritesModule,
        ReviewsModule,
        LocationsModule,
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
