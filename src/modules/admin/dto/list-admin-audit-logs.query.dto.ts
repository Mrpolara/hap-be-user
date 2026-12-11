import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';

/*
 * Admin audit log list query.
 * sortBy whitelist: createdAt (default), action, entityType.
 * q matches action / entityType (ILIKE) or exact entityId/actorId when UUID.
 * Filters: actorId, entityType, entityId, action, createdFrom, createdTo.
 */
export const ADMIN_AUDIT_LOG_SORT_FIELDS = [
    'createdAt',
    'action',
    'entityType',
] as const;
export type AdminAuditLogSortBy = (typeof ADMIN_AUDIT_LOG_SORT_FIELDS)[number];

export class ListAdminAuditLogsQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_AUDIT_LOG_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_AUDIT_LOG_SORT_FIELDS)
    sortBy?: AdminAuditLogSortBy;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    actorId?: string;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    entityId?: string;

    @ApiPropertyOptional({ maxLength: 100 })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    entityType?: string;

    @ApiPropertyOptional({ maxLength: 100 })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    action?: string;

    @ApiPropertyOptional({
        description: 'Inclusive lower bound on created_at (ISO-8601)',
    })
    @IsOptional()
    @IsDateString()
    createdFrom?: string;

    @ApiPropertyOptional({
        description: 'Inclusive upper bound on created_at (ISO-8601)',
    })
    @IsOptional()
    @IsDateString()
    createdTo?: string;
}
