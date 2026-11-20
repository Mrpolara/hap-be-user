import type { ApiResponse } from '@/common/types/api-response.types';

/*
 * Success envelope for /api/v1 handlers.
 * Controllers call this helper and do not assemble the object themselves.
 * apiSuccess always supplies data, so this narrows ApiResponse's nullable
 * data to the value that was passed.
 */
export type ApiSuccess<TData, TMessage extends string = string> = Omit<
    ApiResponse<TData, TMessage>,
    'success' | 'data'
> & {
    success: true;
    data: TData;
};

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
