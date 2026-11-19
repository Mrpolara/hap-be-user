/*
 * Shared success shape `{ success, message, data }`.
 * Handlers build it through apiSuccess. The filter builds the error shape.
 */
export interface ApiResponse<
    TData = unknown,
    TMessage extends string = string,
> {
    success: boolean;
    message: TMessage;
    data: TData | null;
}
