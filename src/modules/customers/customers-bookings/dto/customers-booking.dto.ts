// src/modules/customers/customers-bookings/dto/customer-booking.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import type { Booking } from '@/database/types';

export class CustomerBookingDto {
    /**
     * Unique identifier of the booking.
     */
    @ApiProperty({
        description: 'Unique identifier of the booking.',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    id: Booking['id'];

    /**
     * Unique identifier of the vehicle associated with the booking.
     */
    @ApiProperty({
        description: 'Unique identifier of the booked vehicle.',
        example: '7b8e9f10-e29b-41d4-a716-446655440000',
    })
    vehicleId: Booking['vehicleId'];

    /**
     * Start date and time of the booking.
     */
    @ApiProperty({
        description: 'Start date and time of the booking.',
        example: '2026-10-01T10:00:00.000Z',
    })
    startTime: Booking['startTime'];

    /**
     * End date and time of the booking.
     */
    @ApiProperty({
        description: 'End date and time of the booking.',
        example: '2026-10-03T10:00:00.000Z',
    })
    endTime: Booking['endTime'];

    /**
     * Pickup address for the booking.
     */
    @ApiProperty({
        description: 'Pickup address for the booking.',
        example: 'Ahmedabad Railway Station, Ahmedabad',
        nullable: true,
    })
    pickupAddress: Booking['pickupAddress'];

    /**
     * Drop-off address for the booking.
     */
    @ApiProperty({
        description: 'Drop-off address for the booking.',
        example: 'Sardar Vallabhbhai Patel International Airport, Ahmedabad',
        nullable: true,
    })
    dropoffAddress: Booking['dropoffAddress'];

    /**
     * Latitude of the pickup location.
     */
    @ApiProperty({
        description: 'Latitude of the pickup location.',
        example: 23.0225,
        nullable: true,
    })
    pickupLatitude: Booking['pickupLatitude'];

    /**
     * Longitude of the pickup location.
     */
    @ApiProperty({
        description: 'Longitude of the pickup location.',
        example: 72.5714,
        nullable: true,
    })
    pickupLongitude: Booking['pickupLongitude'];

    /**
     * Latitude of the drop-off location.
     */
    @ApiProperty({
        description: 'Latitude of the drop-off location.',
        example: 23.0732,
        nullable: true,
    })
    dropoffLatitude: Booking['dropoffLatitude'];

    /**
     * Longitude of the drop-off location.
     */
    @ApiProperty({
        description: 'Longitude of the drop-off location.',
        example: 72.6248,
        nullable: true,
    })
    dropoffLongitude: Booking['dropoffLongitude'];

    /**
     * Total amount of the booking.
     */
    @ApiProperty({
        description: 'Total amount of the booking.',
        example: '7500.00',
    })
    totalAmount: Booking['totalAmount'];

    /**
     * Reason provided when the booking is cancelled.
     */
    @ApiProperty({
        description: 'Reason provided when the booking is cancelled.',
        example: 'Customer requested cancellation.',
        nullable: true,
    })
    cancellationReason: Booking['cancellationReason'];

    /**
     * Current status of the booking.
     */
    @ApiProperty({
        description: 'Current status of the booking.',
        example: 'confirmed',
    })
    status: Booking['status'];

    /**
     * Timestamp when the booking was created.
     */
    @ApiProperty({
        description: 'Timestamp when the booking was created.',
        example: '2026-09-29T10:00:00.000Z',
    })
    createdAt: Booking['createdAt'];

    /**
     * Timestamp when the booking was last updated.
     */
    @ApiProperty({
        description: 'Timestamp when the booking was last updated.',
        example: '2026-09-29T10:30:00.000Z',
    })
    updatedAt: Booking['updatedAt'];
}
