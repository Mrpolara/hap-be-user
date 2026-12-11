import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { bookingStatusEnum } from '@/database/schema';
import type { BookingStatus } from '@/database/types';

/*
 * Admin booking list query.
 * sortBy whitelist: createdAt, startTime, endTime, status, totalAmount.
 * q matches booking id or customer/vehicle id (UUID) or customer phone (ILIKE).
 * Default scope: all statuses (ops overview); pass status to narrow.
 */
export const ADMIN_BOOKING_SORT_FIELDS = [
    'createdAt',
    'startTime',
    'endTime',
    'status',
    'totalAmount',
] as const;
export type AdminBookingSortBy = (typeof ADMIN_BOOKING_SORT_FIELDS)[number];

export class ListAdminBookingsQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_BOOKING_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_BOOKING_SORT_FIELDS)
    sortBy?: AdminBookingSortBy;

    @ApiPropertyOptional({ enum: bookingStatusEnum.enumValues })
    @IsOptional()
    @IsIn(bookingStatusEnum.enumValues)
    status?: BookingStatus;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    customerId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    vehicleId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    ownerId?: string;
}
