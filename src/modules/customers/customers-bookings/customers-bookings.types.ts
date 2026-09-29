// src/modules/customers/customers-bookings/customers-bookings.types.ts

import type { ApiResponse } from '@/common/types';
import type { Booking } from '@/database/types';

import { CUSTOMER_BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';

/**
 * Represents the allowed response messages for customer booking APIs.
 */
export type CustomerBookingsApiResponseMessage =
    (typeof CUSTOMER_BOOKING_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_BOOKING_RESPONSE_MESSAGES];

/**
 * Standard API response type used by customer booking endpoints.
 *
 * @template TData Response payload type.
 */
export type CustomerBookingsApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerBookingsApiResponseMessage
>;

/**
 * API response containing a list of customer bookings.
 */
export type CustomerBookingsListResponse = CustomerBookingsApiResponse<
    Booking[]
>;
