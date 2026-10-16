// src/modules/users/users-addresses/users-addresses.types.ts

import type { ApiResponse } from '@/common/types';
import type { UserAddress } from '@/database/types';

import { USER_ADDRESS_RESPONSE_MESSAGES } from './response-messages.constants';

/**
 * Represents the allowed response messages for user address APIs.
 */
export type UserAddressesApiResponseMessage =
    (typeof USER_ADDRESS_RESPONSE_MESSAGES)[keyof typeof USER_ADDRESS_RESPONSE_MESSAGES];

/**
 * Standard API response type used by user address endpoints.
 *
 * @template TData Response payload type.
 */
export type UserAddressesApiResponse<TData = unknown> = ApiResponse<
    TData,
    UserAddressesApiResponseMessage
>;

/**
 * API response containing a list of user addresses.
 */
export type UserAddressesListResponse = UserAddressesApiResponse<UserAddress[]>;

/**
 * API response containing a single user address.
 */
export type UserAddressResponse = UserAddressesApiResponse<UserAddress>;
