import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

/*
 * Ops jobs that may be triggered from admin run-now.
 * Names match the product scripts; they do not expose migrate or seed:admin.
 */
export const ADMIN_JOB_NAMES = [
    'expire_booking_holds',
    'transition_no_shows',
    'release_deposits',
    'create_payouts',
] as const;
export type AdminJobName = (typeof ADMIN_JOB_NAMES)[number];

export class RunAdminJobRequestDto {
    @ApiProperty({ enum: ADMIN_JOB_NAMES })
    @IsIn(ADMIN_JOB_NAMES)
    jobName!: AdminJobName;
}
