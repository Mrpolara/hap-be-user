import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ForbiddenError } from '@/common/exceptions/domain.exception';
import type { UserRole } from '@/database/types';
import type { AuthenticatedUser } from '../auth.types';
import { ROLES_KEY } from '../decorators/roles.decorator';

/*
 * Compares the route's roles with the roles JwtStrategy loaded from
 * user_roles for this request. A revoked grant is already absent there.
 */
@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
            ROLES_KEY,
            [context.getHandler(), context.getClass()],
        );
        if (!requiredRoles?.length) return true;

        const actor = context
            .switchToHttp()
            .getRequest<{ user?: AuthenticatedUser }>().user;
        if (!actor || !requiredRoles.some((role) => actor.roles.includes(role)))
            throw new ForbiddenError('Insufficient role');

        return true;
    }
}
