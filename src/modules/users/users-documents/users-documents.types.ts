// src/modules/users/users-documents/users-documents.types.ts

import type { ApiResponse } from '@/common/types';
import type { UserDocumentDto } from './dto/users-document.dto';

import { USER_DOCUMENT_RESPONSE_MESSAGES } from './response-messages.constants';

/**
 * Represents the allowed response messages for user document APIs.
 */
export type UserDocumentsApiResponseMessage =
    (typeof USER_DOCUMENT_RESPONSE_MESSAGES)[keyof typeof USER_DOCUMENT_RESPONSE_MESSAGES];

/**
 * Standard API response type used by user document endpoints.
 *
 * @template TData Response payload type.
 */
export type UserDocumentsApiResponse<TData = unknown> = ApiResponse<
    TData,
    UserDocumentsApiResponseMessage
>;

/**
 * API response containing a list of user documents.
 */
export type UserDocumentsListResponse = UserDocumentsApiResponse<
    UserDocumentDto[]
>;

/**
 * API response containing a single user document.
 */
export type UserDocumentResponse = UserDocumentsApiResponse<UserDocumentDto>;
