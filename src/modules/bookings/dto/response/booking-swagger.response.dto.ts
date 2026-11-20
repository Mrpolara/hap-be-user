import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { bookingStatusEnum } from '@/database/schema';
import type { Booking } from '@/database/types';

export class BookingVehicleSummaryDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty()
    brand!: string;

    @ApiProperty()
    model!: string;

    @ApiProperty()
    vehicleType!: string;

    @ApiProperty()
    color!: string;
}

/*
 * Stable customer booking view for Swagger. Matches booking.mapper BookingView.
 */
export class BookingViewDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty({ format: 'uuid' })
    customerId!: string;

    @ApiProperty({ enum: bookingStatusEnum.enumValues })
    status!: Booking['status'];

    @ApiProperty({ type: String, format: 'date-time' })
    startAt!: Date;

    @ApiProperty({ type: String, format: 'date-time' })
    endAt!: Date;

    @ApiPropertyOptional({ type: String, nullable: true })
    pickupAddress!: string | null;

    @ApiPropertyOptional({ type: String, nullable: true })
    dropoffAddress!: string | null;

    @ApiProperty({ type: BookingVehicleSummaryDto })
    vehicle!: BookingVehicleSummaryDto;

    @ApiPropertyOptional({ type: String, nullable: true })
    dailyRate!: string | null;

    @ApiProperty({ example: '200.00' })
    rentalAmount!: string;

    @ApiProperty({ example: '0.00' })
    extrasAmount!: string;

    @ApiProperty({ example: '36.00' })
    taxAmount!: string;

    @ApiPropertyOptional({ type: String, nullable: true })
    taxRate!: string | null;

    @ApiProperty({ example: '500.00' })
    depositAmount!: string;

    @ApiProperty({ example: '736.00' })
    totalAmount!: string;

    @ApiProperty({ example: 'INR' })
    currency!: string;

    @ApiProperty({
        description:
            'Captured payment total. Stays 0.00 until Razorpay capture.',
        example: '0.00',
    })
    amountCharged!: string;

    @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
    paymentDeadlineAt!: Date | null;

    @ApiProperty({ example: 0 })
    cancellationFeeBps!: number;

    @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
    cancelledAt!: Date | null;

    @ApiPropertyOptional({ type: String, nullable: true })
    cancelledBy!: string | null;

    @ApiPropertyOptional({ type: String, nullable: true })
    cancellationReason!: string | null;

    @ApiProperty({ type: String, format: 'date-time' })
    createdAt!: Date;

    @ApiProperty({ type: String, format: 'date-time' })
    updatedAt!: Date;
}

export class BookingOkResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: BookingViewDto })
    data!: BookingViewDto;
}

export class BookingListOkResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: BookingViewDto, isArray: true })
    data!: BookingViewDto[];
}
