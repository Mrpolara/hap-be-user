import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

import { documentStatusEnum } from '@/database/schema';
import type { DocumentStatus } from '@/database/types';

export class ListAdminDocumentsQueryDto {
    @ApiPropertyOptional({ enum: documentStatusEnum.enumValues })
    @IsOptional()
    @IsIn(documentStatusEnum.enumValues)
    status?: DocumentStatus;
}
