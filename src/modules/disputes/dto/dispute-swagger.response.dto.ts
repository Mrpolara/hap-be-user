import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DisputeViewDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty({ format: 'uuid' })
    bookingId!: string;

    @ApiProperty({ enum: ['open', 'resolved'] })
    status!: 'open' | 'resolved';

    @ApiPropertyOptional({ type: String, nullable: true })
    reason!: string | null;

    @ApiProperty({ type: String, isArray: true, format: 'uuid' })
    evidenceDocumentIds!: string[];

    @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
    openedBy!: string | null;

    @ApiProperty({ type: String, format: 'date-time' })
    openedAt!: string;

    @ApiPropertyOptional({ type: String, nullable: true })
    resolution!: string | null;

    @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
    resolvedBy!: string | null;

    @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
    resolvedAt!: string | null;

    @ApiPropertyOptional({ type: String, nullable: true })
    depositWithheldAmount!: string | null;

    @ApiPropertyOptional({ type: String, nullable: true })
    payoutAdjustmentAmount!: string | null;
}

export class DisputeOpenedResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: DisputeViewDto })
    data!: DisputeViewDto;
}

export class DisputeResolvedResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: DisputeViewDto })
    data!: DisputeViewDto;
}
