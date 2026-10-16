// src/modules/users/users-addresses/response-messages.constants.ts

/**
 * Response messages used by user address APIs.
 */
export const USER_ADDRESS_RESPONSE_MESSAGES = {
    /**
     * Indicates that the user's addresses were retrieved successfully.
     */
    USER_ADDRESSES_RETRIEVED_SUCCESSFULLY:
        'User addresses retrieved successfully',

    /**
     * Indicates that a user address was created successfully.
     */
    USER_ADDRESS_CREATED_SUCCESSFULLY: 'User address created successfully',
} as const;
