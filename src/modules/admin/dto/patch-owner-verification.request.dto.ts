import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

import { verificationStatusEnum } from '@/database/schema';
import type { VerificationStatus } from '@/database/types';

/*
 * Admin owner verification_status mutation.
 * Allowed targets: under_review, verified, rejected (not pending — pending is
 * the owner-submitted default; admin moves into review or decision).
 */
export const ADMIN_OWNER_VERIFICATION_TARGETS = [
    'under_review',
    'verified',
    'rejected',
] as const satisfies readonly VerificationStatus[];

export type AdminOwnerVerificationTarget =
    (typeof ADMIN_OWNER_VERIFICATION_TARGETS)[number];

export class PatchOwnerVerificationRequestDto {
    @ApiProperty({ enum: ADMIN_OWNER_VERIFICATION_TARGETS })
    @IsIn(ADMIN_OWNER_VERIFICATION_TARGETS)
    status!: AdminOwnerVerificationTarget;

    @ApiPropertyOptional({ maxLength: 500 })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    reason?: string;
}

/* Re-export enum values for Swagger consumers that expect the full list. */
export const ALL_VERIFICATION_STATUSES = verificationStatusEnum.enumValues;
