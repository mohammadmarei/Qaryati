import { GeoRequestFailed } from '../geo-errors';

export interface RetryPolicy {
  /** Time limit for one attempt. */
  timeoutMs: number;
  /** Extra attempts after the first one. */
  retries: number;
  /** Delay before the first retry; doubles each time, with jitter. */
  retryDelayMs: number;
}

/** A `fetch`-compatible function; injected so tests can replace the network. */
export type FetchFn = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<Response>;

export type Sleep = (ms: number) => Promise<void>;

const MAX_RETRY_AFTER_MS = 5000;

/**
 * GET a JSON document with a per-attempt timeout and retries.
 *
 * - each attempt is aborted after `timeoutMs`;
 * - retried: timeouts, network errors, HTTP 429 and 5xx — with exponential
 *   backoff and jitter, or the server's `Retry-After` (capped) when it sends one;
 * - not retried: other 4xx (a bad request will not get better).
 */
export async function getJson<T>(url: string, policy: RetryPolicy, fetchFn: FetchFn, sleep: Sleep = defaultSleep): Promise<T> {
  let lastError: GeoRequestFailed | undefined;

  for (let attempt = 0; attempt <= policy.retries; attempt++) {
    if (attempt > 0) {
      const backoff = policy.retryDelayMs * 2 ** (attempt - 1);
      const jitter = Math.random() * policy.retryDelayMs;
      await sleep(lastError?.retryAfterMs ?? backoff + jitter);
    }

    try {
      return await attemptOnce<T>(url, policy.timeoutMs, fetchFn);
    } catch (err) {
      lastError = err instanceof GeoRequestFailed ? err : new GeoRequestFailed(String(err), true);
      if (!lastError.retryable) throw lastError;
    }
  }
  throw lastError ?? new GeoRequestFailed('Request failed', true);
}

async function attemptOnce<T>(url: string, timeoutMs: number, fetchFn: FetchFn): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetchFn(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    } catch (err) {
      const timedOut = controller.signal.aborted;
      throw new GeoRequestFailed(timedOut ? `Timed out after ${timeoutMs} ms` : `Network error: ${(err as Error).message}`, true);
    }

    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      throw new GeoRequestFailed(`HTTP ${res.status}`, retryable, res.status, retryAfter(res));
    }

    try {
      return (await res.json()) as T;
    } catch {
      throw new GeoRequestFailed(controller.signal.aborted ? `Timed out after ${timeoutMs} ms` : 'Invalid JSON from provider', true);
    }
  } finally {
    clearTimeout(timer);
  }
}

function retryAfter(res: Response): number | undefined {
  const value = res.headers.get('retry-after');
  if (!value) return undefined;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0) return undefined;
  return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
}

const defaultSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
