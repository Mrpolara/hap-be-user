import { ApiProperty } from '@nestjs/swagger';
import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';
import {
    documentStatusEnum,
    documentTypeEnum,
    userRoleEnum,
} from '@/database/schema';
import type { UserRole } from '@/database/types';

export class UserDocumentSummaryDto {
    @ApiProperty({ enum: documentTypeEnum.enumValues })
    documentType: (typeof documentTypeEnum.enumValues)[number];

    @ApiProperty({ enum: documentStatusEnum.enumValues })
    status: (typeof documentStatusEnum.enumValues)[number];
}
export class UserProfileDataDto {
    @ApiProperty({ type: AuthUserResponseDto })
    user: AuthUserResponseDto;
    @ApiProperty({ enum: userRoleEnum.enumValues, isArray: true })
    roles: UserRole[];
    @ApiProperty()
    isOnboarded: boolean;
    @ApiProperty({ type: UserDocumentSummaryDto, isArray: true })
    documents: UserDocumentSummaryDto[];
}
export class UserProfileResponseDto {
    @ApiProperty()
    success: boolean;
    @ApiProperty()
    message: string;
    @ApiProperty({ type: UserProfileDataDto })
    data: UserProfileDataDto;
}
