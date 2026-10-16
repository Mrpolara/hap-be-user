import { SetMetadata } from '@nestjs/common';

import type { UserRole } from '@/database/types';

export const ROLES_KEY = 'roles';

/** Requires an active database-backed role on the authenticated user. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
