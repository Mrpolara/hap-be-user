import type { ExecutionContext } from '@nestjs/common';

import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

const context = (authorization?: string): ExecutionContext =>
    ({
        switchToHttp: () => ({
            getRequest: () => ({ headers: { authorization } }),
        }),
    }) as ExecutionContext;

describe('OptionalJwtAuthGuard', () => {
    const guard = new OptionalJwtAuthGuard();

    it('leaves a request with no credential anonymous', () => {
        expect(guard.canActivate(context())).toBe(true);
        expect(guard.canActivate(context(''))).toBe(true);
    });
});
