import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { verificationStatusEnum } from '@/database/schema';

export class OwnerProfileDataDto {
    @ApiProperty()
    userId: string;

    @ApiProperty()
    displayName: string;

    @ApiProperty({ enum: verificationStatusEnum.enumValues })
    verificationStatus: (typeof verificationStatusEnum.enumValues)[number];

    @ApiPropertyOptional({ nullable: true })
    verifiedAt: Date | null;
}

export class OwnerProfileResponseDto {
    @ApiProperty()
    success: boolean;

    @ApiProperty()
    message: string;

    @ApiProperty({ type: OwnerProfileDataDto })
    data: OwnerProfileDataDto;
}
