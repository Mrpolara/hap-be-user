import { ApiProperty } from '@nestjs/swagger';

export class FavoriteVehicleSummaryDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty()
    brand!: string;

    @ApiProperty()
    model!: string;

    @ApiProperty()
    dailyRate!: string;

    @ApiProperty()
    vehicleType!: string;

    @ApiProperty()
    status!: string;
}

export class FavoriteListItemDto {
    @ApiProperty({ format: 'uuid' })
    vehicleId!: string;

    @ApiProperty({ type: String, format: 'date-time' })
    favoritedAt!: string;

    @ApiProperty({ type: FavoriteVehicleSummaryDto })
    vehicle!: FavoriteVehicleSummaryDto;
}

export class FavoriteListOkResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: FavoriteListItemDto, isArray: true })
    data!: FavoriteListItemDto[];
}

export class FavoriteAddDataDto {
    @ApiProperty({ format: 'uuid' })
    vehicleId!: string;
}

export class FavoriteCreatedResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: FavoriteAddDataDto })
    data!: FavoriteAddDataDto;
}

export class FavoriteRemovedResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({
        nullable: true,
        example: null,
        type: Object,
    })
    data!: Record<string, never> | null;
}
