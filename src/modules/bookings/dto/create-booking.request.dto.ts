import {
    IsDateString,
    IsOptional,
    IsString,
    IsUUID,
    MaxLength,
} from 'class-validator';

export class CreateBookingRequestDto {
    @IsUUID()
    vehicleId!: string;

    @IsDateString()
    startAt!: string;

    @IsDateString()
    endAt!: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    pickupAddress?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    dropoffAddress?: string;
}
