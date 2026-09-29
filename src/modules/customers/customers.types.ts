// src/modules/customers/customers.types.ts

import type { ApiResponse } from '@/common/types';

import { CUSTOMER_RESPONSE_MESSAGES } from './response-messages.constants';

/**
 * Represents the allowed response messages for customer APIs.
 */
export type CustomerApiResponseMessage =
    (typeof CUSTOMER_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_RESPONSE_MESSAGES];

/**
 * Standard API response type used by customer endpoints.
 *
 * @template TData Response payload type.
 */
export type CustomerApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerApiResponseMessage
>;
