import { HttpStatus } from '@nestjs/common';

/*
 * Expected failures for the global exception filter.
 * These are not Nest HTTP exceptions: repositories and services throw them,
 * and the filter alone chooses the HTTP status and envelope.
 */
export class DomainException extends Error {
    readonly statusCode: number;
    readonly code: string;
    readonly data?: unknown;
    readonly retryAfter?: number;

    constructor(
        message: string,
        statusCode: number,
        code: string,
        extra?: { data?: unknown; retryAfter?: number; cause?: unknown },
    ) {
        super(
            message,
            extra?.cause === undefined ? undefined : { cause: extra.cause },
        );
        this.name = new.target.name;
        this.statusCode = statusCode;
        this.code = code;
        this.data = extra?.data;
        this.retryAfter = extra?.retryAfter;
    }
}

/*
 * The caller asked for a row that is not visible to them, or that does not exist.
 */
export class NotFoundError extends DomainException {
    constructor(message: string) {
        super(message, HttpStatus.NOT_FOUND, 'NOT_FOUND');
    }
}

/*
 * The write conflicts with a uniqueness or availability rule the caller can correct
 * by changing the request.
 */
export class ConflictError extends DomainException {
    constructor(message: string) {
        super(message, HttpStatus.CONFLICT, 'CONFLICT');
    }
}

/*
 * The request is well-formed JSON but breaks a business rule checked in a service.
 * DTO failures stay on the validation pipe and HTTP 422.
 */
export class ValidationError extends DomainException {
    constructor(message: string) {
        super(message, HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR');
    }
}

/*
 * The caller is not authenticated, or the credential they presented is not valid.
 */
export class UnauthorizedError extends DomainException {
    constructor(message: string) {
        super(message, HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED');
    }
}

/*
 * The caller is authenticated but is not allowed to perform the action.
 */
export class ForbiddenError extends DomainException {
    constructor(message: string) {
        super(message, HttpStatus.FORBIDDEN, 'FORBIDDEN');
    }
}

/*
 * The caller exceeded a limit.
 * retryAfter is seconds and is copied to the Retry-After header by the filter.
 */
export class RateLimitError extends DomainException {
    constructor(message: string, retryAfter?: number) {
        super(
            message,
            HttpStatus.TOO_MANY_REQUESTS,
            'RATE_LIMITED',
            retryAfter === undefined ? undefined : { retryAfter },
        );
    }
}

/*
 * A dependency the request needs is temporarily unreachable.
 * The message stays generic so provider details are not returned.
 */
export class ServiceUnavailableError extends DomainException {
    constructor(message: string) {
        super(message, HttpStatus.SERVICE_UNAVAILABLE, 'SERVICE_UNAVAILABLE');
    }
}

/*
 * A provider call failed for a reason the caller cannot correct.
 * The message is stable. The cause stays off the HTTP body.
 */
export class IntegrationFailureException extends DomainException {
    constructor(message: string, cause?: unknown) {
        super(message, HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR', {
            cause,
        });
    }
}

/*
 * A row that the database invariant says must exist was not found after a write.
 */
export class PersistenceInvariantException extends DomainException {
    constructor() {
        super(
            'Internal server error',
            HttpStatus.INTERNAL_SERVER_ERROR,
            'PERSISTENCE_INVARIANT',
        );
    }
}

/*
 * Stored document ciphertext cannot be authenticated.
 * The response stays generic so the ciphertext and key material are not echoed.
 */
export class DocumentIntegrityException extends DomainException {
    constructor() {
        super(
            'Unable to read document',
            HttpStatus.INTERNAL_SERVER_ERROR,
            'DOCUMENT_INTEGRITY',
        );
    }
}

/*
 * A required integration setting is missing on a request path.
 */
export class IntegrationNotConfiguredException extends DomainException {
    constructor() {
        super(
            'Internal server error',
            HttpStatus.INTERNAL_SERVER_ERROR,
            'INTEGRATION_NOT_CONFIGURED',
        );
    }
}
