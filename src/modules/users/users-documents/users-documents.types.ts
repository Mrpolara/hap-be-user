import type { ApiResponse } from '@/common/types';
import type { UserDocumentDto } from './dto/users-document.dto';

import { USER_DOCUMENT_RESPONSE_MESSAGES } from './response-messages.constants';

export type UserDocumentsApiResponseMessage =
    (typeof USER_DOCUMENT_RESPONSE_MESSAGES)[keyof typeof USER_DOCUMENT_RESPONSE_MESSAGES];

export type UserDocumentsApiResponse<TData = unknown> = ApiResponse<
    TData,
    UserDocumentsApiResponseMessage
>;

export type UserDocumentsListResponse = UserDocumentsApiResponse<
    UserDocumentDto[]
>;

export type UserDocumentResponse = UserDocumentsApiResponse<UserDocumentDto>;
