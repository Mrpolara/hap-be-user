import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
    IsIn,
    IsInt,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';

/*
 * Shared admin collection GET query contract.
 *
 * Resource DTOs extend this class and add:
 * - sortBy with @IsIn(RESOURCE_SORT_FIELDS) — never accept raw SQL columns
 * - filter fields named after domain columns (status, documentType, ownerId, …)
 *
 * Convention for sortable / filterable / searchable fields:
 * - Document the allowed sortBy keys and what q matches in an intent comment
 *   on the resource DTO (or its service list method).
 * - Filters are optional validated query params; omit means the resource
 *   default scope (for example KYC queue statuses), not an unscoped table
 *   scan, unless that is the documented default.
 * - Controllers pass the DTO to one service method; repositories receive a
 *   resolved whitelist sort key and order from resolveAdminSort, never the
 *   raw client sortBy string as a column identifier.
 */
export const ADMIN_LIST_DEFAULT_PAGE = 1;
export const ADMIN_LIST_DEFAULT_LIMIT = 20;
export const ADMIN_LIST_MAX_LIMIT = 100;
export const ADMIN_SORT_ORDERS = ['asc', 'desc'] as const;
export type AdminSortOrder = (typeof ADMIN_SORT_ORDERS)[number];

export class BaseAdminListQueryDto {
    @ApiPropertyOptional({
        description: 'Search across resource-documented text/id fields',
        maxLength: 100,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    q?: string;

    @ApiPropertyOptional({ enum: ADMIN_SORT_ORDERS, default: 'desc' })
    @IsOptional()
    @IsIn(ADMIN_SORT_ORDERS)
    sortOrder?: AdminSortOrder;

    @ApiPropertyOptional({
        minimum: 1,
        default: ADMIN_LIST_DEFAULT_PAGE,
    })
    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsInt()
    @Min(1)
    page?: number;

    @ApiPropertyOptional({
        minimum: 1,
        maximum: ADMIN_LIST_MAX_LIMIT,
        default: ADMIN_LIST_DEFAULT_LIMIT,
    })
    @IsOptional()
    @Transform(({ value }) => Number(value))
    @IsInt()
    @Min(1)
    @Max(ADMIN_LIST_MAX_LIMIT)
    limit?: number;
}
