import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { payoutStatusEnum } from '@/database/schema';
import type { PayoutStatus } from '@/database/types';

/*
 * Admin payouts ledger list.
 * sortBy whitelist: createdAt, eligibleAt, status, amount.
 * q matches payout id or owner id (UUID).
 */
export const ADMIN_PAYOUT_SORT_FIELDS = [
    'createdAt',
    'eligibleAt',
    'status',
    'amount',
] as const;
export type AdminPayoutSortBy = (typeof ADMIN_PAYOUT_SORT_FIELDS)[number];

export class ListAdminPayoutsQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_PAYOUT_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_PAYOUT_SORT_FIELDS)
    sortBy?: AdminPayoutSortBy;

    @ApiPropertyOptional({ enum: payoutStatusEnum.enumValues })
    @IsOptional()
    @IsIn(payoutStatusEnum.enumValues)
    status?: PayoutStatus;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    ownerId?: string;
}
