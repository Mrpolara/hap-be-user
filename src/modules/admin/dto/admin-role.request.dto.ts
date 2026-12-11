import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

/*
 * Staff roles only. customer and owner grants stay on product onboarding paths.
 */
export const ADMIN_STAFF_ROLES = ['platform_admin', 'sub_admin'] as const;
export type AdminStaffRole = (typeof ADMIN_STAFF_ROLES)[number];

export class AdminRoleRequestDto {
    @ApiProperty({ enum: ADMIN_STAFF_ROLES })
    @IsIn(ADMIN_STAFF_ROLES)
    role!: AdminStaffRole;
}
