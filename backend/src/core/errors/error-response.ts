import type { ErrorDetail } from '../../common/errors/domain-errors';

/**
 * The single error body returned by every endpoint.
 *
 * {
 *   "statusCode": 400,
 *   "error": "VALIDATION_FAILED",
 *   "message": "Request validation failed",
 *   "details": [{ "field": "year", "messages": ["year must not be greater than 2035"] }],
 *   "requestId": "4b1f…",
 *   "timestamp": "2026-10-16T10:00:00.000Z",
 *   "path": "/api/v1/villages/12/population-records"
 * }
 *
 * `error` is a stable, machine-readable code clients can branch on;
 * `message` is for humans and may change.
 */
export interface ErrorResponse {
  statusCode: number;
  error: string;
  message: string;
  details?: ErrorDetail[];
  requestId?: string;
  timestamp: string;
  path: string;
}

/** Default codes for HTTP statuses that are not raised as DomainErrors. */
export const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_ERROR',
  503: 'SERVICE_UNAVAILABLE',
};
