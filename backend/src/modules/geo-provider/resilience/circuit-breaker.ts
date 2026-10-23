/**
 * Stops calling a provider that keeps failing.
 *
 * After `threshold` consecutive failed calls the circuit opens: calls fail at
 * once for `cooldownMs`, instead of each request waiting for timeouts and
 * retries. After the cooldown one trial call is let through (half-open); if
 * it succeeds the circuit closes again, if it fails it stays open.
 */
export class CircuitBreaker {
  private failures = 0;
  private openUntil = 0;
  private trialInFlight = false;

  constructor(
    private readonly threshold: number,
    private readonly cooldownMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  get state(): 'closed' | 'open' | 'half-open' {
    if (this.failures < this.threshold) return 'closed';
    return this.now() < this.openUntil ? 'open' : 'half-open';
  }

  /**
   * Runs `fn` unless the circuit is open; `onOpen` builds the error to throw then.
   * `countsAsFailure` decides which errors open the circuit (default: all).
   */
  async run<T>(fn: () => Promise<T>, onOpen: () => Error, countsAsFailure: (err: unknown) => boolean = () => true): Promise<T> {
    const state = this.state;
    if (state === 'open' || (state === 'half-open' && this.trialInFlight)) throw onOpen();

    const trial = state === 'half-open';
    if (trial) this.trialInFlight = true;
    try {
      const result = await fn();
      this.failures = 0;
      return result;
    } catch (err) {
      if (!countsAsFailure(err)) {
        if (trial) this.failures = 0;
        throw err;
      }
      this.failures = Math.max(this.failures + 1, trial ? this.threshold : 0);
      if (this.failures >= this.threshold) this.openUntil = this.now() + this.cooldownMs;
      throw err;
    } finally {
      if (trial) this.trialInFlight = false;
    }
  }
}
