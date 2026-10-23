import { GeoRequestFailed } from '../geo-errors';
import { getJson, type FetchFn } from './http-json-client';

const policy = { timeoutMs: 50, retries: 2, retryDelayMs: 10 };
const noSleep = jest.fn(async () => undefined);
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('getJson', () => {
  beforeEach(() => noSleep.mockClear());

  it('returns the parsed body', async () => {
    const fetchFn = jest.fn(async () => json({ ok: 1 })) as unknown as FetchFn;
    await expect(getJson('http://x', policy, fetchFn, noSleep)).resolves.toEqual({ ok: 1 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('retries a server error and succeeds', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ ok: 2 })) as unknown as FetchFn;
    await expect(getJson('http://x', policy, fetchFn, noSleep)).resolves.toEqual({ ok: 2 });
    expect(noSleep).toHaveBeenCalledTimes(1);
  });

  it('waits longer before each retry (exponential backoff)', async () => {
    const fetchFn = jest.fn(async () => json({}, 500)) as unknown as FetchFn;
    await expect(getJson('http://x', policy, fetchFn, noSleep)).rejects.toBeInstanceOf(GeoRequestFailed);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    const [first, second] = noSleep.mock.calls.map((c) => (c as unknown as [number])[0]);
    expect(first).toBeGreaterThanOrEqual(10);
    expect(first).toBeLessThan(20);
    expect(second).toBeGreaterThanOrEqual(20);
    expect(second).toBeLessThan(30);
  });

  it('does not retry a request the provider rejects (4xx)', async () => {
    const fetchFn = jest.fn(async () => json({ error: true }, 400)) as unknown as FetchFn;
    await expect(getJson('http://x', policy, fetchFn, noSleep)).rejects.toMatchObject({ retryable: false, status: 400 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('retries 429 and respects Retry-After (capped)', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(json({}, 429, { 'retry-after': '1' }))
      .mockResolvedValueOnce(json({ ok: 3 })) as unknown as FetchFn;
    await expect(getJson('http://x', policy, fetchFn, noSleep)).resolves.toEqual({ ok: 3 });
    expect(noSleep).toHaveBeenCalledWith(1000);
  });

  it('aborts an attempt that takes longer than the timeout, then retries', async () => {
    const hanging: FetchFn = (_url, init) =>
      new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    const fetchFn = jest.fn(hanging);
    const started = Date.now();
    const error = await getJson('http://x', policy, fetchFn, noSleep).catch((e: unknown) => e);
    expect(error).toMatchObject({ retryable: true, message: 'Timed out after 50 ms' });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('retries network errors', async () => {
    const fetchFn = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(json({ ok: 4 })) as unknown as FetchFn;
    await expect(getJson('http://x', policy, fetchFn, noSleep)).resolves.toEqual({ ok: 4 });
  });

  it('makes exactly one attempt when retries is 0', async () => {
    const fetchFn = jest.fn(async () => json({}, 502)) as unknown as FetchFn;
    await expect(getJson('http://x', { ...policy, retries: 0 }, fetchFn, noSleep)).rejects.toMatchObject({ status: 502 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
