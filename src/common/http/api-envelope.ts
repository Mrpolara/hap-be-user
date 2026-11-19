import type { ApiResponse } from '@/common/types/api-response.types';

/*
 * Success envelope for /api/v1 handlers.
 * Controllers call this helper and do not assemble the object themselves.
 */
export type ApiSuccess<TData, TMessage extends string = string> = ApiResponse<
    TData,
    TMessage
> & { success: true };

/*
 * Error envelope emitted only by the global exception filter.
 * `code` is always present. `data` is present only when a domain error carries it.
 */
export type ApiErrorBody = {
    success: false;
    message: string;
    code: string;
    data?: unknown;
};

export const apiSuccess = <TData, TMessage extends string>(
    message: TMessage,
    data: TData,
): ApiSuccess<TData, TMessage> => ({
    success: true,
    message,
    data,
});
