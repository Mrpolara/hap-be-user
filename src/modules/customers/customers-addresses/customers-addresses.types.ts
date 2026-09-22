// src/modules/customers/customers-addresses/customers-addresses.types.ts

import type { ApiResponse } from '@/common/types';
import type { CustomerAddress } from '@/database/types';

import { CUSTOMER_ADDRESS_RESPONSE_MESSAGES } from './response-messages.constants';

export type CustomerAddressesApiResponseMessage =
    (typeof CUSTOMER_ADDRESS_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_ADDRESS_RESPONSE_MESSAGES];

export type CustomerAddressesApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerAddressesApiResponseMessage
>;

export type CustomerAddressesListResponse = CustomerAddressesApiResponse<
    CustomerAddress[]
>;

export type CustomerAddressResponse =
    CustomerAddressesApiResponse<CustomerAddress>;
