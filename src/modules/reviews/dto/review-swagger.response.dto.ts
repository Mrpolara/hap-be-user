import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ReviewViewDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty({ format: 'uuid' })
    bookingId!: string;

    @ApiProperty({ format: 'uuid' })
    vehicleId!: string;

    @ApiProperty({ minimum: 1, maximum: 5 })
    rating!: number;

    @ApiPropertyOptional({ type: String, nullable: true })
    comment!: string | null;

    @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
    hiddenAt!: string | null;

    @ApiProperty({ type: String, format: 'date-time' })
    createdAt!: string;

    @ApiProperty({ type: String, format: 'date-time' })
    updatedAt!: string;
}

export class ReviewCreatedResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: ReviewViewDto })
    data!: ReviewViewDto;
}

export class ReviewUpdatedResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: ReviewViewDto })
    data!: ReviewViewDto;
}

export class ReviewHiddenResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: ReviewViewDto })
    data!: ReviewViewDto;
}
