import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';

import {
    ConflictError,
    ForbiddenError,
    IntegrationFailureException,
    NotFoundError,
    RateLimitError,
    ServiceUnavailableError,
    UnauthorizedError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { apiSuccess } from './api-envelope';
import { mapException } from './exception-envelope';

describe('api envelope', () => {
    it('returns the success envelope without extra fields', () => {
        expect(apiSuccess('Booking created successfully', { id: '1' })).toEqual(
            {
                success: true,
                message: 'Booking created successfully',
                data: { id: '1' },
            },
        );
    });

    it('maps named domain errors to status and code', () => {
        expect(
            mapException(new NotFoundError('Booking not found')),
        ).toMatchObject({
            statusCode: 404,
            message: 'Booking not found',
            code: 'NOT_FOUND',
            log: false,
        });
        expect(
            mapException(new ConflictError('Vehicle is unavailable')),
        ).toMatchObject({
            statusCode: 409,
            code: 'CONFLICT',
        });
        expect(
            mapException(new ValidationError('endAt must be after startAt')),
        ).toMatchObject({
            statusCode: 400,
            message: 'endAt must be after startAt',
            code: 'VALIDATION_ERROR',
            log: false,
        });
        expect(
            mapException(new UnauthorizedError('Invalid refresh token')),
        ).toMatchObject({
            statusCode: 401,
            message: 'Invalid refresh token',
            code: 'UNAUTHORIZED',
            log: false,
        });
        expect(
            mapException(new ForbiddenError('User is suspended')),
        ).toMatchObject({
            statusCode: 403,
            message: 'User is suspended',
            code: 'FORBIDDEN',
            log: false,
        });
        expect(
            mapException(
                new RateLimitError(
                    'Too many requests. Please try again later.',
                    12,
                ),
            ),
        ).toMatchObject({
            statusCode: 429,
            message: 'Too many requests. Please try again later.',
            code: 'RATE_LIMITED',
            retryAfter: 12,
            log: false,
        });
        expect(
            mapException(new ServiceUnavailableError('Storage is unavailable')),
        ).toMatchObject({
            statusCode: 503,
            message: 'Storage is unavailable',
            code: 'SERVICE_UNAVAILABLE',
            log: true,
        });
        expect(
            mapException(new IntegrationFailureException('Unable to send OTP')),
        ).toMatchObject({
            statusCode: 500,
            message: 'Unable to send OTP',
            code: 'INTERNAL_ERROR',
            log: true,
        });
    });

    it('assigns a code when a Nest HTTP exception does not carry one', () => {
        const mapped = mapException(
            new BadRequestException('Cursor is invalid'),
        );
        expect(mapped).toMatchObject({
            statusCode: 400,
            message: 'Cursor is invalid',
            code: 'BAD_REQUEST',
            log: false,
        });
    });

    it('keeps Retry-After for rate-limit bodies and names the code', () => {
        const mapped = mapException(
            new HttpException(
                {
                    message: 'Too many requests. Please try again later.',
                    retryAfter: 12,
                },
                HttpStatus.TOO_MANY_REQUESTS,
            ),
        );
        expect(mapped).toMatchObject({
            statusCode: 429,
            message: 'Too many requests. Please try again later.',
            code: 'RATE_LIMITED',
            retryAfter: 12,
            log: false,
        });
    });

    it('hides unexpected failures behind the internal envelope', () => {
        expect(mapException(new Error('secret detail'))).toEqual({
            statusCode: 500,
            message: 'Internal server error',
            code: 'INTERNAL_ERROR',
            log: true,
        });
    });
});
