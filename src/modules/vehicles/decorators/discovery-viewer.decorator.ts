import { createParamDecorator, ExecutionContext } from '@nestjs/common';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';

/*
 * The viewer on a public discovery route.
 * Undefined when the caller sent no credential. Set only after
 * OptionalJwtAuthGuard accepts a bearer token.
 */
export const DiscoveryViewer = createParamDecorator(
    (
        _data: unknown,
        context: ExecutionContext,
    ): AuthenticatedUser | undefined =>
        context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>().user,
);
