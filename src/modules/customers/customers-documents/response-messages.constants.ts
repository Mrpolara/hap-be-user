// src/modules/customers/customers-documents/response-messages.constants.ts

/**
 * Response messages used by customer document APIs.
 */
export const CUSTOMER_DOCUMENT_RESPONSE_MESSAGES = {
    /**
     * Indicates that the customer's documents were retrieved successfully.
     */
    CUSTOMER_DOCUMENTS_RETRIEVED_SUCCESSFULLY:
        'Customer documents retrieved successfully',

    /**
     * Indicates that a customer document was created successfully.
     */
    CUSTOMER_DOCUMENT_CREATED_SUCCESSFULLY:
        'Customer document created successfully',
} as const;
