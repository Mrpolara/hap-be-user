// src/modules/auth/decorators/current-user.decorator.ts

import { createParamDecorator, ExecutionContext } from '@nestjs/common';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';

interface AuthenticatedRequest {
    user: AuthenticatedUser;
}

/**
 * Extracts the authenticated user from the current HTTP request.
 *
 * The user is populated by {@link JwtAuthGuard} and {@link JwtStrategy}
 * after successful JWT authentication.
 *
 * @returns The authenticated user's ID and session ID.
 */
export const CurrentUser = createParamDecorator(
    (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
        const request = context
            .switchToHttp()
            .getRequest<AuthenticatedRequest>();

        return request.user;
    },
);
