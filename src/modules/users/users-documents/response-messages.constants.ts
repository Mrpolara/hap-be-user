// src/modules/users/users-documents/response-messages.constants.ts

/**
 * Response messages used by user document APIs.
 */
export const USER_DOCUMENT_RESPONSE_MESSAGES = {
    /**
     * Indicates that the user's documents were retrieved successfully.
     */
    USER_DOCUMENTS_RETRIEVED_SUCCESSFULLY:
        'User documents retrieved successfully',

    /**
     * Indicates that a user document was created successfully.
     */
    USER_DOCUMENT_CREATED_SUCCESSFULLY: 'User document created successfully',
} as const;
