// src/modules/customers/customers-bookings/customers-bookings.types.ts

import type { ApiResponse } from '@/common/types';
import type { Booking } from '@/database/types';

import { CUSTOMER_BOOKING_RESPONSE_MESSAGES } from './response-messages.constants';

export type CustomerBookingsApiResponseMessage =
    (typeof CUSTOMER_BOOKING_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_BOOKING_RESPONSE_MESSAGES];

export type CustomerBookingsApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerBookingsApiResponseMessage
>;

export type CustomerBookingsListResponse = CustomerBookingsApiResponse<
    Booking[]
>;
