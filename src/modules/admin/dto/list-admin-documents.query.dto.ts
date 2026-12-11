import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { BaseAdminListQueryDto } from '@/common/http/admin-list-query.dto';
import { documentStatusEnum, documentTypeEnum } from '@/database/schema';
import type { DocumentStatus, DocumentType } from '@/database/types';

/*
 * Admin KYC document list query.
 * sortBy whitelist: createdAt, updatedAt, reviewedAt, status, documentType.
 * q matches userId (exact UUID) or user phone_e164 / first_name / last_name
 * (case-insensitive contains). Document numbers are never searched.
 * Default status scope when omitted: pending + under_review.
 */
export const ADMIN_DOCUMENT_SORT_FIELDS = [
    'createdAt',
    'updatedAt',
    'reviewedAt',
    'status',
    'documentType',
] as const;
export type AdminDocumentSortBy =
    (typeof ADMIN_DOCUMENT_SORT_FIELDS)[number];

export class ListAdminDocumentsQueryDto extends BaseAdminListQueryDto {
    @ApiPropertyOptional({ enum: ADMIN_DOCUMENT_SORT_FIELDS })
    @IsOptional()
    @IsIn(ADMIN_DOCUMENT_SORT_FIELDS)
    sortBy?: AdminDocumentSortBy;

    @ApiPropertyOptional({ enum: documentStatusEnum.enumValues })
    @IsOptional()
    @IsIn(documentStatusEnum.enumValues)
    status?: DocumentStatus;

    @ApiPropertyOptional({ enum: documentTypeEnum.enumValues })
    @IsOptional()
    @IsIn(documentTypeEnum.enumValues)
    documentType?: DocumentType;

    @ApiPropertyOptional({ format: 'uuid' })
    @IsOptional()
    @IsUUID()
    userId?: string;
}
