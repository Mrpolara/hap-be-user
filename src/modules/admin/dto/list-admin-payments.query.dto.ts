import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { paymentStatusEnum } from '@/database/schema';
import type { PaymentStatus } from '@/database/types';

/*
 * Admin payment list query.
 * sortBy whitelist: createdAt, paidAt, status, amount.
 * q matches payment/booking id (UUID) or provider_order_id / provider_payment_id.
 * Default scope: all statuses; pass status=failed for the failures queue.
 */
export const ADMIN_PAYMENT_SORT_FIELDS = [
    'createdAt',
    'paidAt',
    'status',
    'amount',
] as const;
export type AdminPaymentSortBy = (typeof ADMIN_PAYMENT_SORT_FIELDS)[number];

export class ListAdminPaymentsQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_PAYMENT_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_PAYMENT_SORT_FIELDS)
    sortBy?: AdminPaymentSortBy;

    @ApiPropertyOptional({ enum: paymentStatusEnum.enumValues })
    @IsOptional()
    @IsIn(paymentStatusEnum.enumValues)
    status?: PaymentStatus;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    bookingId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    customerId?: string;
}
