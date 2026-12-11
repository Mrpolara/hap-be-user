import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';

import {
    ADMIN_STAFF_ROLES,
    type AdminStaffRole,
} from './admin-role.request.dto';

/*
 * Admin staff list (platform_admin / sub_admin holders).
 * sortBy whitelist: grantedAt, createdAt, phoneE164.
 * q matches user id (UUID), phone, first/last name.
 */
export const ADMIN_STAFF_SORT_FIELDS = [
    'grantedAt',
    'createdAt',
    'phoneE164',
] as const;
export type AdminStaffSortBy = (typeof ADMIN_STAFF_SORT_FIELDS)[number];

export class ListAdminStaffQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_STAFF_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_STAFF_SORT_FIELDS)
    sortBy?: AdminStaffSortBy;

    @ApiPropertyOptional({ enum: ADMIN_STAFF_ROLES })
    @IsOptional()
    @IsIn(ADMIN_STAFF_ROLES)
    role?: AdminStaffRole;
}
