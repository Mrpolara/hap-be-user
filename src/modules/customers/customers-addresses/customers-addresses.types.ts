// src/modules/customers/customers-addresses/customers-addresses.types.ts

import type { ApiResponse } from '@/common/types';
import type { CustomerAddress } from '@/database/types';

import { CUSTOMER_ADDRESS_RESPONSE_MESSAGES } from './response-messages.constants';

/**
 * Represents the allowed response messages for customer address APIs.
 */
export type CustomerAddressesApiResponseMessage =
    (typeof CUSTOMER_ADDRESS_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_ADDRESS_RESPONSE_MESSAGES];

/**
 * Standard API response type used by customer address endpoints.
 *
 * @template TData Response payload type.
 */
export type CustomerAddressesApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerAddressesApiResponseMessage
>;

/**
 * API response containing a list of customer addresses.
 */
export type CustomerAddressesListResponse = CustomerAddressesApiResponse<
    CustomerAddress[]
>;

/**
 * API response containing a single customer address.
 */
export type CustomerAddressResponse =
    CustomerAddressesApiResponse<CustomerAddress>;
