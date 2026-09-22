// src/common/pipes/validation.pipe.ts

import {
    Injectable,
    UnprocessableEntityException,
    ValidationError,
    ValidationPipe,
} from '@nestjs/common';

const getValidationMessages = (errors: ValidationError[]): string[] =>
    errors.flatMap((error) => [
        ...Object.values(error.constraints ?? {}),
        ...getValidationMessages(error.children ?? []),
    ]);

@Injectable()
export class AppValidationPipe extends ValidationPipe {
    constructor() {
        super({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
            stopAtFirstError: true,

            validationError: {
                target: false,
                value: false,
            },

            exceptionFactory: (errors) =>
                new UnprocessableEntityException(
                    getValidationMessages(errors)[0] ?? 'Validation failed',
                ),
        });
    }
}
