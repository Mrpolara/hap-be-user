import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';

/*
 * Admin master_features catalog list query.
 * sortBy whitelist: name (default), createdAt, updatedAt, isActive.
 * q matches name / description (ILIKE) or exact id when UUID.
 * isActive filters active/inactive; omit returns all.
 * No pricing fields — catalog names only.
 */
export const ADMIN_FEATURE_SORT_FIELDS = [
    'name',
    'createdAt',
    'updatedAt',
    'isActive',
] as const;
export type AdminFeatureSortBy = (typeof ADMIN_FEATURE_SORT_FIELDS)[number];

export class ListAdminFeaturesQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_FEATURE_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_FEATURE_SORT_FIELDS)
    sortBy?: AdminFeatureSortBy;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(({ value }) => {
        if (value === undefined || value === null || value === '') return undefined;
        if (value === true || value === 'true' || value === '1') return true;
        if (value === false || value === 'false' || value === '0') return false;
        return value;
    })
    @IsBoolean()
    isActive?: boolean;
}
