// src/modules/users/users-addresses/users-addresses.types.ts

import type { ApiResponse } from '@/common/types';

import type { UserAddressDto } from './dto/users-address.dto';
import { USER_ADDRESS_RESPONSE_MESSAGES } from './response-messages.constants';

export type UserAddressesApiResponseMessage =
    (typeof USER_ADDRESS_RESPONSE_MESSAGES)[keyof typeof USER_ADDRESS_RESPONSE_MESSAGES];

export type UserAddressesApiResponse<TData = unknown> = ApiResponse<
    TData,
    UserAddressesApiResponseMessage
>;

export type UserAddressesListResponse = UserAddressesApiResponse<
    UserAddressDto[]
>;

export type UserAddressResponse = UserAddressesApiResponse<UserAddressDto>;
