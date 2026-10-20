/**
 * Errors that services throw to express a domain outcome without knowing
 * about HTTP. The global exception filter in `core` maps them to the API's
 * single error format.
 */

export interface ErrorDetail {
  /** Dotted path of the offending field, e.g. `names.0.value`. */
  field: string;
  messages: string[];
}

export abstract class DomainError extends Error {
  abstract readonly statusCode: number;
  readonly code: string;
  readonly details?: ErrorDetail[];

  protected constructor(message: string, code: string, details?: ErrorDetail[]) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}

/** 400 — the request payload or query is invalid. */
export class ValidationFailedError extends DomainError {
  readonly statusCode = 400;

  constructor(details: ErrorDetail[], message = 'Request validation failed') {
    super(message, 'VALIDATION_FAILED', details);
  }
}

/** 401 — the caller is not authenticated (missing, invalid or expired credentials). */
export class UnauthenticatedError extends DomainError {
  readonly statusCode = 401;

  constructor(message = 'Authentication required', code = 'UNAUTHORIZED') {
    super(message, code);
  }
}

/** 403 — the caller is authenticated but not allowed to do this. */
export class ForbiddenError extends DomainError {
  readonly statusCode = 403;

  constructor(message = 'You are not allowed to perform this action', code = 'FORBIDDEN') {
    super(message, code);
  }
}

/** 404 — the requested resource does not exist. */
export class NotFoundError extends DomainError {
  readonly statusCode = 404;

  constructor(resource: string, id?: string | number, code = 'NOT_FOUND') {
    super(id === undefined ? `${resource} not found` : `${resource} ${id} not found`, code);
  }
}

/** 409 — the change conflicts with existing data (duplicates, concurrent edits). */
export class ConflictError extends DomainError {
  readonly statusCode = 409;

  constructor(message: string, code = 'CONFLICT', details?: ErrorDetail[]) {
    super(message, code, details);
  }
}

/** 422 — the payload is well-formed but breaks a domain rule. */
export class BusinessRuleError extends DomainError {
  readonly statusCode = 422;

  constructor(message: string, code = 'BUSINESS_RULE_VIOLATION', details?: ErrorDetail[]) {
    super(message, code, details);
  }
}
