// src/modules/customers/customers.types.ts

import type { ApiResponse } from '@/common/types';

import { CUSTOMER_RESPONSE_MESSAGES } from './response-messages.constants';

export type CustomerApiResponseMessage =
    (typeof CUSTOMER_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_RESPONSE_MESSAGES];

export type CustomerApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerApiResponseMessage
>;
