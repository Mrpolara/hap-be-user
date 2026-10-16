import { SetMetadata } from '@nestjs/common';

export const DISCOVERY_RATE_LIMITED_KEY = 'discoveryRateLimited';
export const DiscoveryRateLimited = () =>
    SetMetadata(DISCOVERY_RATE_LIMITED_KEY, true);
