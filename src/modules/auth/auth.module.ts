// src/modules/auth/auth.module.ts

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthRateLimitsGuard } from './guards/auth-rate-limits.guard';
import { APP_GUARD } from '@nestjs/core';

import { DatabaseModule } from '@/database/database.module';
import { TwilioModule } from '@/integrations/twilio/twilio.module';
import { UsersModule } from '@/modules/users/users.module';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { JwtStrategy } from './jwt.strategy';
import { SessionRepository } from './session.repository';
import { TokenService } from './token.service';
import { AuthRateLimitsRepository } from './auth-rate-limits.repository';
import { AuthRateLimitsService } from './auth-rate-limits.service';

/**
 * Provides authentication and session-management functionality.
 *
 * Integrates:
 * - Twilio OTP verification
 * - JWT access and refresh tokens
 * - User management
 * - Database-backed sessions
 */
@Module({
    imports: [
        DatabaseModule,
        TwilioModule,
        UsersModule,
        JwtModule.register({}),
        PassportModule.register({ defaultStrategy: 'jwt' }),
    ],
    controllers: [AuthController],
    providers: [
        AuthService,
        SessionRepository,
        TokenService,
        JwtAuthGuard,
        { provide: APP_GUARD, useClass: AuthRateLimitsGuard },
        { provide: APP_GUARD, useExisting: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        JwtStrategy,
        AuthRateLimitsRepository,
        AuthRateLimitsService,
    ],
    exports: [AuthService, JwtAuthGuard, AuthRateLimitsService],
})
export class AuthModule {}
