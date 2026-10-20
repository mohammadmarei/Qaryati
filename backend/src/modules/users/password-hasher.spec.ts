import bcrypt from 'bcryptjs';
import { PasswordHasher } from './password-hasher';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('verifies the right password and rejects others', async () => {
    const hash = await hasher.hash('zaytoun-1948');
    expect(await hasher.verify('zaytoun-1948', hash)).toBe(true);
    expect(await hasher.verify('zaytoun-1949', hash)).toBe(false);
  });

  it('stores the algorithm and parameters, never the password', async () => {
    const hash = await hasher.hash('zaytoun-1948');
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(hash).not.toContain('zaytoun');
  });

  it('salts every hash', async () => {
    expect(await hasher.hash('same-password')).not.toBe(await hasher.hash('same-password'));
  });

  it('returns false for malformed hashes instead of throwing', async () => {
    for (const bad of ['', 'plain-text', 'bcrypt$10$abc', 'scrypt$16384$8$1$c2FsdA==$']) {
      expect(await hasher.verify('x', bad)).toBe(false);
    }
  });

  it('accepts bcrypt hashes from the seed data and asks for them to be replaced', async () => {
    const legacy = await bcrypt.hash('seeded-password', 4);
    expect(await hasher.verify('seeded-password', legacy)).toBe(true);
    expect(await hasher.verify('other-password', legacy)).toBe(false);
    expect(hasher.needsRehash(legacy)).toBe(true);
    expect(hasher.needsRehash(await hasher.hash('x'))).toBe(false);
  });
});
