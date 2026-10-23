import { CircuitBreaker } from './circuit-breaker';

describe('CircuitBreaker', () => {
  let now = 0;
  const clock = () => now;
  const fail = () => Promise.reject(new Error('down'));
  const ok = () => Promise.resolve('ok');
  const open = () => new Error('open');

  beforeEach(() => (now = 0));

  it('opens after the threshold of consecutive failures and fails fast', async () => {
    const breaker = new CircuitBreaker(3, 1000, clock);
    for (let i = 0; i < 3; i++) await expect(breaker.run(fail, open)).rejects.toThrow('down');
    expect(breaker.state).toBe('open');
    const fn = jest.fn(ok);
    await expect(breaker.run(fn, open)).rejects.toThrow('open');
    expect(fn).not.toHaveBeenCalled();
  });

  it('a success resets the count', async () => {
    const breaker = new CircuitBreaker(2, 1000, clock);
    await expect(breaker.run(fail, open)).rejects.toThrow();
    await breaker.run(ok, open);
    await expect(breaker.run(fail, open)).rejects.toThrow();
    expect(breaker.state).toBe('closed');
  });

  it('after the cooldown lets one trial through; success closes it', async () => {
    const breaker = new CircuitBreaker(1, 1000, clock);
    await expect(breaker.run(fail, open)).rejects.toThrow();
    now = 1000;
    expect(breaker.state).toBe('half-open');
    await expect(breaker.run(ok, open)).resolves.toBe('ok');
    expect(breaker.state).toBe('closed');
  });

  it('a failed trial opens it again for a full cooldown', async () => {
    const breaker = new CircuitBreaker(2, 1000, clock);
    await expect(breaker.run(fail, open)).rejects.toThrow();
    await expect(breaker.run(fail, open)).rejects.toThrow();
    now = 1500;
    await expect(breaker.run(fail, open)).rejects.toThrow('down');
    expect(breaker.state).toBe('open');
    now = 2400;
    expect(breaker.state).toBe('open');
  });

  it('only one trial call at a time while half-open', async () => {
    const breaker = new CircuitBreaker(1, 1000, clock);
    await expect(breaker.run(fail, open)).rejects.toThrow();
    now = 1000;
    let release!: () => void;
    const slow = breaker.run(() => new Promise<string>((r) => (release = () => r('ok'))), open);
    await expect(breaker.run(ok, open)).rejects.toThrow('open');
    release();
    await expect(slow).resolves.toBe('ok');
  });

  it('ignores errors that do not count as failures', async () => {
    const breaker = new CircuitBreaker(1, 1000, clock);
    await expect(breaker.run(fail, open, () => false)).rejects.toThrow('down');
    expect(breaker.state).toBe('closed');
  });
});
