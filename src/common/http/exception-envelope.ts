import { HttpException, HttpStatus } from '@nestjs/common';

import { DomainException } from '@/common/exceptions/domain.exception';

/*
 * Turns any thrown value into the error envelope fields.
 * DomainException.code wins. Other HTTP failures still receive a stable code
 * so clients never see an error body without `code`.
 */
export type MappedException = {
    statusCode: number;
    message: string;
    code: string;
    data?: unknown;
    retryAfter?: number;
    log: boolean;
};

type ExceptionBody = {
    message?: string | string[];
    code?: unknown;
    data?: unknown;
    retryAfter?: unknown;
};

const CODE_BY_STATUS: Readonly<Record<number, string>> = {
    [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
    [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
    [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
    [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
    [HttpStatus.CONFLICT]: 'CONFLICT',
    [HttpStatus.UNPROCESSABLE_ENTITY]: 'VALIDATION_ERROR',
    [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
    [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_ERROR',
    [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
};

const readBody = (exception: HttpException): ExceptionBody | undefined => {
    const response = exception.getResponse();
    if (typeof response !== 'object' || response === null) return undefined;
    return response;
};

const httpMessage = (exception: HttpException): string => {
    const response = exception.getResponse();
    if (typeof response === 'string') return response;
    const body = readBody(exception);
    if (!body) return exception.message;
    if (Array.isArray(body.message))
        return body.message[0] ?? exception.message;
    if (typeof body.message === 'string') return body.message;
    return exception.message;
};

const retryAfter = (value: unknown): number | undefined => {
    if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value <= 0
    ) {
        return undefined;
    }
    return value;
};

/*
 * Stable machine code for an HTTP status that did not carry one.
 */
export const codeForStatus = (statusCode: number): string =>
    CODE_BY_STATUS[statusCode] ?? `HTTP_${statusCode}`;

export const mapException = (exception: unknown): MappedException => {
    if (exception instanceof DomainException) {
        return {
            statusCode: exception.statusCode,
            message: exception.message,
            code: exception.code,
            data: exception.data,
            retryAfter: exception.retryAfter,
            log: exception.statusCode >= 500,
        };
    }

    if (exception instanceof HttpException) {
        const statusCode = exception.getStatus();
        const body = readBody(exception);
        const explicit =
            body && typeof body.code === 'string' && body.code.length > 0
                ? body.code
                : undefined;
        return {
            statusCode,
            message: httpMessage(exception),
            code: explicit ?? codeForStatus(statusCode),
            data: body && 'data' in body ? body.data : undefined,
            retryAfter: retryAfter(body?.retryAfter),
            log: statusCode >= 500,
        };
    }

    return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
        code: 'INTERNAL_ERROR',
        log: true,
    };
};
