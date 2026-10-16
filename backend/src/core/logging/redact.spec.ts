import { REDACTED, redact } from './redact';

describe('redact', () => {
  it('masks sensitive keys at any depth', () => {
    const result = redact({
      email: 'a@b.ps',
      password: 'hunter2',
      nested: { accessToken: 'abc', headers: { Authorization: 'Bearer x' } },
      list: [{ apiKey: 'k' }],
    });

    expect(result).toEqual({
      email: 'a@b.ps',
      password: REDACTED,
      nested: { accessToken: REDACTED, headers: { Authorization: REDACTED } },
      list: [{ apiKey: REDACTED }],
    });
  });

  it('leaves primitives untouched', () => {
    expect(redact('text')).toBe('text');
    expect(redact(null)).toBeNull();
  });
});
