import { ApiProperty } from '@nestjs/swagger';

export class UserUploadDataDto {
    @ApiProperty() storageKey: string;
    @ApiProperty() uploadUrl: string;
    @ApiProperty({ enum: ['PUT'] }) method: 'PUT';
    @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
    headers: Record<string, string>;
    @ApiProperty({ format: 'date-time' }) expiresAt: string;
    @ApiProperty() maxBytes: number;
}

export class CreateUserUploadResponseDto {
    @ApiProperty() success: boolean;
    @ApiProperty() message: string;
    @ApiProperty({ type: UserUploadDataDto }) data: UserUploadDataDto;
}
