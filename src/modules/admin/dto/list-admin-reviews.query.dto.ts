import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
    IsBoolean,
    IsIn,
    IsInt,
    IsOptional,
    IsUUID,
    Max,
    Min,
} from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';

/*
 * Admin review inbox query.
 * sortBy whitelist: createdAt (default), updatedAt, rating, hiddenAt.
 * q matches review/booking/vehicle/customer id when UUID, else ILIKE comment.
 * hidden=true|false filters visibility; omit returns all.
 * rating filters exact 1–5 when set.
 */
export const ADMIN_REVIEW_SORT_FIELDS = [
    'createdAt',
    'updatedAt',
    'rating',
    'hiddenAt',
] as const;
export type AdminReviewSortBy = (typeof ADMIN_REVIEW_SORT_FIELDS)[number];

export class ListAdminReviewsQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_REVIEW_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_REVIEW_SORT_FIELDS)
    sortBy?: AdminReviewSortBy;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    vehicleId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    customerId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    bookingId?: string;

    @ApiPropertyOptional({
        description: 'When true, only hidden; when false, only visible',
    })
    @IsOptional()
    @Transform(({ value }) => {
        if (value === undefined || value === null || value === '') return undefined;
        if (value === true || value === 'true' || value === '1') return true;
        if (value === false || value === 'false' || value === '0') return false;
        return value;
    })
    @IsBoolean()
    hidden?: boolean;

    @ApiPropertyOptional({ minimum: 1, maximum: 5 })
    @IsOptional()
    @Transform(({ value }) =>
        value === undefined || value === null || value === ''
            ? undefined
            : Number(value),
    )
    @IsInt()
    @Min(1)
    @Max(5)
    rating?: number;
}
