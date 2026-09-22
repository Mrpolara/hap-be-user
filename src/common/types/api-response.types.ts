// src/common/types/api-response.types.ts

export interface ApiResponse<
    TData = unknown,
    TMessage extends string = string,
> {
    success: boolean;
    message: TMessage;
    data: TData | null;
}
