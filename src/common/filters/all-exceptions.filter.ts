import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import type { ApiErrorBody } from '@/common/http/api-envelope';
import { mapException } from '@/common/http/exception-envelope';

/*
 * Owns every HTTP error body.
 * Controllers and services do not catch domain failures to reshape them.
 * Unexpected errors are logged without the exception message, which may contain
 * request data or secrets. The client receives only the stable envelope.
 */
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
        const mapped = mapException(exception);

        if (mapped.log) {
            this.logger.error(
                {
                    method: request.method,
                    statusCode: mapped.statusCode,
                },
                'Unhandled application exception',
            );
        }

        if (mapped.retryAfter !== undefined) {
            reply.header('Retry-After', mapped.retryAfter);
        }

        const response: ApiErrorBody = {
            success: false,
            message: mapped.message,
            code: mapped.code,
            ...(mapped.data !== undefined ? { data: mapped.data } : {}),
        };

        this.httpAdapterHost.httpAdapter.reply(
            reply,
            response,
            mapped.statusCode,
        );
    }
}
