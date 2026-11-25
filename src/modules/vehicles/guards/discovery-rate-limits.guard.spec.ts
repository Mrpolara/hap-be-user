import { Controller, Get } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';

import { DiscoveryRateLimited } from '../decorators/discovery-rate-limited.decorator';
import { DiscoveryRateLimitsGuard } from './discovery-rate-limits.guard';

@DiscoveryRateLimited()
@Controller('vehicles')
class LimitedController {
    @Get()
    list() {
        return undefined;
    }
}

@Controller('other')
class OpenController {
    @Get()
    list() {
        return undefined;
    }
}

const contextFor = (
    controller: new (...args: never[]) => object,
): ExecutionContext =>
    ({
        getHandler: () =>
            function discoveryHandler(this: void): undefined {
                return undefined;
            },
        getClass: () => controller,
        switchToHttp: () => ({
            getRequest: () => ({ ip: '203.0.113.5' }),
        }),
    }) as ExecutionContext;

describe('DiscoveryRateLimitsGuard', () => {
    const limits = { consume: jest.fn() };
    const guard = new DiscoveryRateLimitsGuard(
        new Reflector(),
        limits as never,
    );

    beforeEach(() => {
        limits.consume.mockReset();
        limits.consume.mockResolvedValue(undefined);
    });

    it('enforces class-level discovery metadata', async () => {
        await expect(
            guard.canActivate(contextFor(LimitedController)),
        ).resolves.toBe(true);
        expect(limits.consume).toHaveBeenCalledWith(
            'discoveryIp',
            '203.0.113.5',
        );
    });

    it('does not limit controllers without the metadata', async () => {
        await expect(
            guard.canActivate(contextFor(OpenController)),
        ).resolves.toBe(true);
        expect(limits.consume).not.toHaveBeenCalled();
    });
});
