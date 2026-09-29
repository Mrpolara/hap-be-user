// src/modules/auth/guards/jwt-auth.guard.ts

import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Protects routes that require a valid JWT access token.
 *
 * The `jwt` strategy validates the token and the associated
 * active session before allowing the request to continue.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
