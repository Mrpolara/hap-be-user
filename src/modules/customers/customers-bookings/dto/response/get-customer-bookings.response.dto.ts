// src/modules/customers/customers-bookings/dto/response/get-customer-bookings.response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

import { CustomerBookingDto } from '@/modules/customers/customers-bookings/dto/customers-booking.dto';

export class GetCustomerBookingsResponseDto {
    /**
     * List of bookings belonging to the authenticated customer.
     */
    @ApiProperty({
        description: 'List of customer bookings.',
        type: () => [CustomerBookingDto],
    })
    data: CustomerBookingDto[];
}
