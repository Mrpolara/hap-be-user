import { SetMetadata } from '@nestjs/common';

import type { UserRole } from '@/database/types';

export const ROLES_KEY = 'roles';

/*
 * Requires an unrevoked database role. RolesGuard reads the roles loaded
 * for this request, not a role claim.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
