// src/modules/customers/customers-documents/customers-documents.types.ts

import type { ApiResponse } from '@/common/types';
import type { CustomerDocument } from '@/database/types';

import { CUSTOMER_DOCUMENT_RESPONSE_MESSAGES } from './response-messages.constants';

export type CustomerDocumentsApiResponseMessage =
    (typeof CUSTOMER_DOCUMENT_RESPONSE_MESSAGES)[keyof typeof CUSTOMER_DOCUMENT_RESPONSE_MESSAGES];

export type CustomerDocumentsApiResponse<TData = unknown> = ApiResponse<
    TData,
    CustomerDocumentsApiResponseMessage
>;

export type CustomerDocumentsListResponse = CustomerDocumentsApiResponse<
    CustomerDocument[]
>;

export type CustomerDocumentResponse =
    CustomerDocumentsApiResponse<CustomerDocument>;
