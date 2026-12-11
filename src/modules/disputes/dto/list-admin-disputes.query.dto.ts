import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { disputeStatusEnum } from '@/database/schema';

/*
 * Admin dispute list query.
 * sortBy whitelist: openedAt, resolvedAt, status.
 * q matches id or bookingId (exact UUID) or reason (case-insensitive contains).
 * Default status scope when omitted: open.
 */
export const ADMIN_DISPUTE_SORT_FIELDS = [
    'openedAt',
    'resolvedAt',
    'status',
] as const;
export type AdminDisputeSortBy = (typeof ADMIN_DISPUTE_SORT_FIELDS)[number];

export class ListAdminDisputesQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_DISPUTE_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_DISPUTE_SORT_FIELDS)
    sortBy?: AdminDisputeSortBy;

    @ApiPropertyOptional({ enum: disputeStatusEnum.enumValues })
    @IsOptional()
    @IsIn(disputeStatusEnum.enumValues)
    status?: (typeof disputeStatusEnum.enumValues)[number];

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    bookingId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    openedBy?: string;
}
