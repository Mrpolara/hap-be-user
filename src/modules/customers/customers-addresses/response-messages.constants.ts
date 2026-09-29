// src/modules/customers/customers-addresses/response-messages.constants.ts

/**
 * Response messages used by customer address APIs.
 */
export const CUSTOMER_ADDRESS_RESPONSE_MESSAGES = {
    /**
     * Indicates that the customer's addresses were retrieved successfully.
     */
    CUSTOMER_ADDRESSES_RETRIEVED_SUCCESSFULLY:
        'Customer addresses retrieved successfully',

    /**
     * Indicates that a customer address was created successfully.
     */
    CUSTOMER_ADDRESS_CREATED_SUCCESSFULLY:
        'Customer address created successfully',
} as const;
