// src/modules/auth/auth.module.ts

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { DatabaseModule } from '@/database/database.module';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';
import { TwilioModule } from '@/integrations/twilio/twilio.module';
import { UsersModule } from '@/modules/users/users.module';
import { CustomersModule } from '@/modules/customers/customers.module';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';
import { SessionRepository } from './session.repository';
import { TokenService } from './token.service';

/**
 * Provides authentication and session-management functionality.
 *
 * Integrates:
 * - Firebase authentication
 * - Twilio OTP verification
 * - JWT access and refresh tokens
 * - User management
 * - Database-backed sessions
 */
@Module({
    imports: [
        DatabaseModule,
        FirebaseModule,
        TwilioModule,
        UsersModule,
        CustomersModule,
        JwtModule.register({}),
        PassportModule.register({ defaultStrategy: 'jwt' }),
    ],
    controllers: [AuthController],
    providers: [
        AuthService,
        SessionRepository,
        TokenService,
        JwtAuthGuard,
        JwtStrategy,
    ],
    exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
