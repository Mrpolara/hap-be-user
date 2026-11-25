// src/types/fastify.d.ts

import type { AuthenticatedUser } from '@/modules/auth/auth.types';

declare module 'fastify' {
    interface FastifyRequest {
        user: AuthenticatedUser;
        rawBody?: Buffer | string;
    }
}
