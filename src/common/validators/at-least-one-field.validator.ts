// src/common/validators/at-least-one-field.validator.ts

import {
    registerDecorator,
    ValidationArguments,
    ValidationOptions,
    ValidatorConstraint,
    ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'atLeastOneField', async: false })
export class AtLeastOneFieldConstraint implements ValidatorConstraintInterface {
    validate(_: unknown, args: ValidationArguments): boolean {
        const object = args.object as Record<string, unknown>;
        const fields = args.constraints as string[];

        return fields.some((field) => {
            const value = object[field];

            return value !== undefined && value !== null && value !== '';
        });
    }

    defaultMessage(args: ValidationArguments): string {
        const fields = args.constraints as string[];

        return `At least one of the following fields must be provided: ${fields.join(', ')}`;
    }
}

/**
 * Requires at least one of the specified fields to be provided.
 *
 * @param fields Fields that can satisfy the validation requirement.
 * @param validationOptions Optional class-validator options.
 */
export function AtLeastOneField(
    fields: string[],
    validationOptions?: ValidationOptions,
): PropertyDecorator {
    return (target: object, propertyKey: string | symbol) => {
        registerDecorator({
            name: 'atLeastOneField',
            target: target.constructor,
            propertyName: propertyKey.toString(),
            constraints: fields,
            options: validationOptions,
            validator: AtLeastOneFieldConstraint,
        });
    };
}
