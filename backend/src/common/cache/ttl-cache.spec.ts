import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  let now = 0;
  const clock = () => now;
  beforeEach(() => (now = 0));

  it('returns a value until it expires', () => {
    const cache = new TtlCache<number>(1000, 10, clock);
    cache.set('a', 1);
    now = 999;
    expect(cache.get('a')).toBe(1);
    now = 1000;
    expect(cache.get('a')).toBeUndefined();
  });

  it('drops the least recently used entry when full', () => {
    const cache = new TtlCache<number>(1000, 2, clock);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a');
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });

  it('keeps null as a known answer', () => {
    const cache = new TtlCache<number | null>(1000, 10, clock);
    cache.set('sea', null);
    expect(cache.get('sea')).toBeNull();
  });

  it('caches nothing when the time limit is 0', () => {
    const cache = new TtlCache<number>(0, 10, clock);
    cache.set('a', 1);
    expect(cache.get('a')).toBeUndefined();
  });

  it('loads once, then serves from the cache', async () => {
    const cache = new TtlCache<string>(1000, 10, clock);
    const load = jest.fn(async () => 'v');
    await expect(cache.getOrLoad('k', load)).resolves.toEqual({ value: 'v', hit: false });
    await expect(cache.getOrLoad('k', load)).resolves.toEqual({ value: 'v', hit: true });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('merges concurrent loads of the same key into one call', async () => {
    const cache = new TtlCache<string>(1000, 10, clock);
    let resolve!: (v: string) => void;
    const load = jest.fn(() => new Promise<string>((r) => (resolve = r)));
    const both = Promise.all([cache.getOrLoad('k', load), cache.getOrLoad('k', load)]);
    resolve('v');
    expect((await both).map((r) => r.value)).toEqual(['v', 'v']);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not cache a failed load', async () => {
    const cache = new TtlCache<string>(1000, 10, clock);
    await expect(cache.getOrLoad('k', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    await expect(cache.getOrLoad('k', async () => 'v')).resolves.toEqual({ value: 'v', hit: false });
  });
});
