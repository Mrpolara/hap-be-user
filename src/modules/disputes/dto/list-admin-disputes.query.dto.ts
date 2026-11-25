import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

import { disputeStatusEnum } from '@/database/schema';

export class ListAdminDisputesQueryDto {
    @ApiPropertyOptional({ enum: disputeStatusEnum.enumValues })
    @IsOptional()
    @IsIn(disputeStatusEnum.enumValues)
    status?: (typeof disputeStatusEnum.enumValues)[number];
}
