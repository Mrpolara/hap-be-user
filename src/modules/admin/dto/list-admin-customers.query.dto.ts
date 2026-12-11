import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { userStatusEnum } from '@/database/schema';
import type { UserStatus } from '@/database/types';

/*
 * Admin customer list query.
 * sortBy whitelist: createdAt, updatedAt, status, phoneE164, firstName.
 * q matches id (exact UUID), phone_e164, first_name, or last_name (ILIKE).
 * Default scope: users with an unrevoked customer role (not soft-deleted).
 */
export const ADMIN_CUSTOMER_SORT_FIELDS = [
    'createdAt',
    'updatedAt',
    'status',
    'phoneE164',
    'firstName',
] as const;
export type AdminCustomerSortBy = (typeof ADMIN_CUSTOMER_SORT_FIELDS)[number];

export class ListAdminCustomersQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_CUSTOMER_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_CUSTOMER_SORT_FIELDS)
    sortBy?: AdminCustomerSortBy;

    @ApiPropertyOptional({ enum: userStatusEnum.enumValues })
    @IsOptional()
    @IsIn(userStatusEnum.enumValues)
    status?: UserStatus;
}
