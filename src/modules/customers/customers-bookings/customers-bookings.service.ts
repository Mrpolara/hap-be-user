import { Injectable } from '@nestjs/common';

import { BookingsService } from '@/modules/bookings/bookings.service';
import type { BookingView } from '@/modules/bookings/booking.mapper';

/*
 * Alias over the booking service. There is no second query or mapper.
 */
@Injectable()
export class CustomersBookingsService {
    constructor(private readonly bookings: BookingsService) {}

    /*
     * Lists the caller's bookings in the shared booking view.
     */
    findByUserId(userId: string): Promise<BookingView[]> {
        return this.bookings.list(userId);
    }
}
