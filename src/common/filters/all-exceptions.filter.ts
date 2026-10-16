// src/common/filters/all-exceptions.filter.ts

import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpException,
    HttpStatus,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

type ExceptionResponse = {
    message?: string | string[];
    error?: string;
    retryAfter?: number;
};

type ErrorResponse = {
    success: false;
    message: string;
};

const getExceptionMessage = (exception: HttpException): string => {
    const response = exception.getResponse();

    if (typeof response === 'string') {
        return response;
    }

    if (typeof response !== 'object' || response === null) {
        return exception.message;
    }

    const body = response as ExceptionResponse;

    if (Array.isArray(body.message)) {
        return body.message[0] ?? exception.message;
    }

    if (typeof body.message === 'string') {
        return body.message;
    }

    return exception.message;
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    constructor(
        private readonly httpAdapterHost: HttpAdapterHost,

        @InjectPinoLogger(AllExceptionsFilter.name)
        private readonly logger: PinoLogger,
    ) {}

    catch(exception: unknown, host: ArgumentsHost): void {
        const ctx = host.switchToHttp();

        const request = ctx.getRequest<FastifyRequest>();

        const reply = ctx.getResponse<FastifyReply>();

        const isHttpException = exception instanceof HttpException;

        const statusCode: HttpStatus = isHttpException
            ? exception.getStatus()
            : HttpStatus.INTERNAL_SERVER_ERROR;

        const message = isHttpException
            ? getExceptionMessage(exception)
            : 'Internal server error';

        if (
            !isHttpException ||
            statusCode >= HttpStatus.INTERNAL_SERVER_ERROR
        ) {
            this.logger.error(
                {
                    method: request.method,
                    statusCode,
                },
                'Unhandled application exception',
            );
        }

        if (isHttpException && statusCode === HttpStatus.TOO_MANY_REQUESTS) {
            const body = exception.getResponse() as ExceptionResponse;
            if (Number.isSafeInteger(body.retryAfter) && body.retryAfter! > 0)
                reply.header('Retry-After', body.retryAfter!);
        }

        const response: ErrorResponse = {
            success: false,
            message,
        };

        this.httpAdapterHost.httpAdapter.reply(reply, response, statusCode);
    }
}
