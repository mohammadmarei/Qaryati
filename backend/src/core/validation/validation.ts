import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { ValidationFailedError, type ErrorDetail } from '../../common/errors/domain-errors';

/** Flattens nested class-validator errors into `field.path` + messages. */
export function toErrorDetails(errors: ValidationError[], parent = ''): ErrorDetail[] {
  return errors.flatMap((e) => {
    const field = parent ? `${parent}.${e.property}` : e.property;
    const own: ErrorDetail[] = e.constraints ? [{ field, messages: Object.values(e.constraints) }] : [];
    return [...own, ...toErrorDetails(e.children ?? [], field)];
  });
}

/**
 * Global request validation:
 * - unknown properties are rejected (protects against mass assignment);
 * - payloads are transformed into DTO instances (numbers in query strings
 *   become numbers via `@Type(() => Number)`);
 * - failures become `VALIDATION_FAILED` with one entry per field.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: false,
    exceptionFactory: (errors) => new ValidationFailedError(toErrorDetails(errors)),
  });
}
