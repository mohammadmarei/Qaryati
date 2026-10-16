import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { DomainError, type ErrorDetail } from '../../common/errors/domain-errors';
import { RequestContext } from '../context/request-context';
import { STATUS_CODES, type ErrorResponse } from './error-response';

interface MappedError {
  statusCode: number;
  error: string;
  message: string;
  details?: ErrorDetail[];
}

/** MySQL error codes we translate instead of returning a 500. */
const MYSQL_ERRORS: Record<string, MappedError> = {
  ER_DUP_ENTRY: { statusCode: 409, error: 'DUPLICATE_RESOURCE', message: 'A record with the same unique values already exists' },
  ER_NO_REFERENCED_ROW_2: { statusCode: 422, error: 'INVALID_REFERENCE', message: 'A referenced record does not exist' },
  ER_ROW_IS_REFERENCED_2: { statusCode: 409, error: 'RESOURCE_IN_USE', message: 'The record is still referenced by other data' },
};

/**
 * The only place that turns exceptions into HTTP error responses.
 * Internal details (SQL, stack traces, driver messages) are logged with the
 * request id and never sent to the client.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const mapped = this.map(exception);
    const body: ErrorResponse = {
      ...mapped,
      requestId: RequestContext.requestId,
      timestamp: new Date().toISOString(),
      path: req.originalUrl.split('?')[0],
    };

    if (mapped.statusCode >= 500 && !(exception instanceof HttpException)) {
      this.logger.error(
        { msg: 'Unhandled error', error: mapped.error, cause: exception instanceof Error ? exception.message : String(exception) },
        exception instanceof Error ? exception.stack : undefined,
      );
    } else if (mapped.statusCode >= 500) {
      // Deliberate 5xx such as 503 from the readiness check: expected, no stack trace needed.
      this.logger.warn({ msg: 'Service error', status: mapped.statusCode, error: mapped.error, cause: mapped.message });
    } else {
      this.logger.debug({ msg: 'Request rejected', status: mapped.statusCode, error: mapped.error });
    }

    if (!res.headersSent) res.status(mapped.statusCode).json(body);
  }

  private map(exception: unknown): MappedError {
    if (exception instanceof DomainError) {
      return { statusCode: exception.statusCode, error: exception.code, message: exception.message, details: exception.details };
    }

    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }

    if (exception instanceof EntityNotFoundError) {
      return { statusCode: 404, error: 'NOT_FOUND', message: 'Resource not found' };
    }

    if (exception instanceof QueryFailedError) {
      const code = (exception.driverError as { code?: string } | undefined)?.code;
      const known = code ? MYSQL_ERRORS[code] : undefined;
      if (known) return known;
    }

    // Body-parser errors that Nest does not wrap (e.g. payload too large) arrive as plain errors with a status.
    // Malformed JSON is already converted by Nest into a BadRequestException and handled above.
    const status = (exception as { status?: unknown } | null)?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return { statusCode: status, error: STATUS_CODES[status] ?? 'BAD_REQUEST', message: (exception as Error).message || 'Bad request' };
    }

    return { statusCode: 500, error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' };
  }

  private fromHttpException(exception: HttpException): MappedError {
    const statusCode = exception.getStatus();
    const response = exception.getResponse();
    let message = exception.message;

    if (typeof response === 'object' && response !== null) {
      const m = (response as { message?: unknown }).message;
      if (typeof m === 'string') message = m;
      else if (Array.isArray(m)) message = m.join('; ');
    } else if (typeof response === 'string') {
      message = response;
    }

    // Never echo internal messages for server errors.
    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR && statusCode !== HttpStatus.SERVICE_UNAVAILABLE) {
      message = 'An unexpected error occurred';
    }

    return { statusCode, error: STATUS_CODES[statusCode] ?? `HTTP_${statusCode}`, message };
  }
}
