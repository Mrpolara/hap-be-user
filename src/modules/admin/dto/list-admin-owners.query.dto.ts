import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { userStatusEnum, verificationStatusEnum } from '@/database/schema';
import type { UserStatus, VerificationStatus } from '@/database/types';

/*
 * Admin owner list query.
 * sortBy whitelist: createdAt, updatedAt, status, verificationStatus, displayName.
 * q matches user id (exact UUID), phone, first/last name, or display_name (ILIKE).
 * Default scope: users with an unrevoked owner role and an owner_profiles row.
 */
export const ADMIN_OWNER_SORT_FIELDS = [
    'createdAt',
    'updatedAt',
    'status',
    'verificationStatus',
    'displayName',
] as const;
export type AdminOwnerSortBy = (typeof ADMIN_OWNER_SORT_FIELDS)[number];

export class ListAdminOwnersQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_OWNER_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_OWNER_SORT_FIELDS)
    sortBy?: AdminOwnerSortBy;

    @ApiPropertyOptional({ enum: userStatusEnum.enumValues })
    @IsOptional()
    @IsIn(userStatusEnum.enumValues)
    status?: UserStatus;

    @ApiPropertyOptional({ enum: verificationStatusEnum.enumValues })
    @IsOptional()
    @IsIn(verificationStatusEnum.enumValues)
    verificationStatus?: VerificationStatus;
}
