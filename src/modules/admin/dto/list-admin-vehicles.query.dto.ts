import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { vehicleStatusEnum, vehicleTypeEnum } from '@/database/schema';
import type { VehicleStatus, VehicleType } from '@/database/types';

/*
 * Admin vehicle list query.
 * sortBy whitelist: submittedAt, createdAt, updatedAt, reviewedAt, status,
 * dailyRate, brand.
 * q matches id (exact UUID), registration_number_normalized, brand, or model
 * (case-insensitive contains).
 * Default status scope when omitted: pending_verification (review queue).
 */
export const ADMIN_VEHICLE_SORT_FIELDS = [
    'submittedAt',
    'createdAt',
    'updatedAt',
    'reviewedAt',
    'status',
    'dailyRate',
    'brand',
] as const;
export type AdminVehicleSortBy = (typeof ADMIN_VEHICLE_SORT_FIELDS)[number];

export class ListAdminVehiclesQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_VEHICLE_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_VEHICLE_SORT_FIELDS)
    sortBy?: AdminVehicleSortBy;

    @ApiPropertyOptional({ enum: vehicleStatusEnum.enumValues })
    @IsOptional()
    @IsIn(vehicleStatusEnum.enumValues)
    status?: VehicleStatus;

    @ApiPropertyOptional({ enum: vehicleTypeEnum.enumValues })
    @IsOptional()
    @IsIn(vehicleTypeEnum.enumValues)
    vehicleType?: VehicleType;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    ownerId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    cityId?: string;
}
