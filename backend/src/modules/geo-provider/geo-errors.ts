import { DomainError } from '../../common/errors/domain-errors';

/**
 * 503 — the external geo service did not answer usefully (timeout, network
 * error, server error, or it is temporarily skipped after repeated failures).
 * The rest of the API keeps working; only geo lookups are affected.
 */
export class GeoProviderUnavailableError extends DomainError {
  readonly statusCode = 503;

  constructor(message = 'The external map service is not available right now; try again later') {
    super(message, 'GEO_PROVIDER_UNAVAILABLE');
  }
}

/**
 * Raised by the HTTP client. `retryable` tells the retry policy whether
 * another attempt can help (timeouts, network errors, 429, 5xx) or not (other 4xx).
 */
export class GeoRequestFailed extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'GeoRequestFailed';
  }
}
