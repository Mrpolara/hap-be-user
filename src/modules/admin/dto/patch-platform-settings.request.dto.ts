import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
    IsBoolean,
    IsInt,
    IsOptional,
    Max,
    Min,
    ValidateIf,
} from 'class-validator';

/*
 * Platform settings patch. commissionBps is store-only / reserved —
 * FUTURE(HAP-commission): do not invent deduction when writing this field.
 */
export class PatchPlatformSettingsRequestDto {
    @ApiPropertyOptional({ minimum: 0, maximum: 10_000 })
    @IsOptional()
    @Transform(({ value }) =>
        value === undefined || value === null ? value : Number(value),
    )
    @IsInt()
    @Min(0)
    @Max(10_000)
    cancellationFeeBps?: number;

    @ApiPropertyOptional({
        minimum: 0,
        maximum: 10_000,
        nullable: true,
        description: 'Reserved — not deducted in v1',
    })
    @IsOptional()
    @ValidateIf((_, value) => value !== null && value !== undefined)
    @Transform(({ value }) =>
        value === undefined || value === null ? value : Number(value),
    )
    @IsInt()
    @Min(0)
    @Max(10_000)
    commissionBps?: number | null;

    @ApiPropertyOptional({ minimum: 1 })
    @IsOptional()
    @Transform(({ value }) =>
        value === undefined || value === null ? value : Number(value),
    )
    @IsInt()
    @Min(1)
    paymentDeadlineMinutes?: number;

    @ApiPropertyOptional({ minimum: 1 })
    @IsOptional()
    @Transform(({ value }) =>
        value === undefined || value === null ? value : Number(value),
    )
    @IsInt()
    @Min(1)
    ownerApprovalDeadlineMinutes?: number;

    @ApiPropertyOptional({ minimum: 0 })
    @IsOptional()
    @Transform(({ value }) =>
        value === undefined || value === null ? value : Number(value),
    )
    @IsInt()
    @Min(0)
    disputeWindowDays?: number;

    @ApiPropertyOptional({ minimum: 0, maximum: 100 })
    @IsOptional()
    @Transform(({ value }) =>
        value === undefined || value === null ? value : Number(value),
    )
    @IsInt()
    @Min(0)
    @Max(100)
    kycRetentionYears?: number;

    @ApiPropertyOptional()
    @IsOptional()
    @IsBoolean()
    accountErasurePolicyConfirmed?: boolean;
}
