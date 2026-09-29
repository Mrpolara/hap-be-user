// src/modules/customers/customers-documents/customers-documents.types.ts

import type { ApiResponse } from '@/common/types';
import type { CustomerDocument } from '@/database/types';

import { CUSTOMER_DOCUMENT_RESPONSE_MESSAGES } from './response-messages.constants';

/**
 * Represents the allowed response messages for customer document APIs.
 */
export type CustomerDocumentsApiResponseMessage =
    (typeof CUSTOMER_DOCUMENT_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_DOCUMENT_RESPONSE_MESSAGES];

/**
 * Standard API response type used by customer document endpoints.
 *
 * @template TData Response payload type.
 */
export type CustomerDocumentsApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerDocumentsApiResponseMessage
>;

/**
 * API response containing a list of customer documents.
 */
export type CustomerDocumentsListResponse = CustomerDocumentsApiResponse<
    CustomerDocument[]
>;

/**
 * API response containing a single customer document.
 */
export type CustomerDocumentResponse =
    CustomerDocumentsApiResponse<CustomerDocument>;
