// src/modules/customers/response-messages.constants.ts

/**
 * Response messages used by customer profile APIs.
 */
export const CUSTOMER_RESPONSE_MESSAGES = {
    /**
     * Indicates that the customer's profile was retrieved successfully.
     */
    CUSTOMER_PROFILE_RETRIEVED_SUCCESSFULLY:
        'Customer profile retrieved successfully',

    /**
     * Indicates that the customer's profile was updated successfully.
     */
    CUSTOMER_PROFILE_UPDATED_SUCCESSFULLY:
        'Customer profile updated successfully',
} as const;
