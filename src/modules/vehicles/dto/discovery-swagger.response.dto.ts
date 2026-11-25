import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DiscoveryCityDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty()
    name!: string;

    @ApiProperty()
    state!: string;
}

/*
 * Public discovery vehicle card. Coordinates are coarse; owner id is omitted.
 */
export class PublicVehicleDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty()
    brand!: string;

    @ApiProperty()
    model!: string;

    @ApiProperty()
    manufacturingYear!: number;

    @ApiProperty()
    seatingCapacity!: number;

    @ApiProperty()
    color!: string;

    @ApiProperty()
    vehicleType!: string;

    @ApiProperty()
    transmission!: string;

    @ApiProperty()
    fuelType!: string;

    @ApiProperty({ example: '500.00' })
    dailyRate!: string;

    @ApiProperty({ example: '1000.00' })
    securityDeposit!: string;

    @ApiProperty()
    area!: string;

    @ApiProperty({ type: DiscoveryCityDto })
    city!: DiscoveryCityDto;

    @ApiPropertyOptional({ type: String, nullable: true })
    imageUrl!: string | null;

    @ApiPropertyOptional({ type: Number, nullable: true })
    distanceKm!: number | null;

    @ApiProperty({ description: 'Coarse grid latitude (about 1.1 km).' })
    latitude!: number;

    @ApiProperty({ description: 'Coarse grid longitude (about 1.1 km).' })
    longitude!: number;

    @ApiProperty()
    rating!: number;

    @ApiProperty()
    ratingCount!: number;

    @ApiProperty({ type: String, format: 'date-time' })
    createdAt!: Date;

    @ApiPropertyOptional({
        description:
            'Present only when the request carries a valid bearer token.',
    })
    isFavorite?: boolean;
}

export class DiscoveryPageDataDto {
    @ApiProperty({ type: PublicVehicleDto, isArray: true })
    vehicles!: PublicVehicleDto[];

    @ApiPropertyOptional({ type: String, nullable: true })
    nextCursor!: string | null;
}

export class DiscoveryListOkResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: DiscoveryPageDataDto })
    data!: DiscoveryPageDataDto;
}

export class DiscoveryOneOkResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: PublicVehicleDto })
    data!: PublicVehicleDto;
}
