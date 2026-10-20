import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/*
 * Password hashing with scrypt from Node's standard library.
 *
 * scrypt is memory-hard (slows down GPU cracking), needs no native add-on
 * (no build tools in the Alpine image) and no extra dependency. Parameters
 * are stored inside each hash, so they can be raised later without breaking
 * existing passwords:
 *
 *   scrypt$<N>$<r>$<p>$<salt base64>$<key base64>
 *
 * bcrypt hashes ($2a$ / $2b$ / $2y$, as in qaryati_seed.sql) are still
 * accepted; `needsRehash` tells the caller to replace them with scrypt after
 * a successful login.
 */

const PARAMS = { N: 16384, r: 8, p: 1 } as const;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const MAX_MEMORY = 64 * 1024 * 1024;
const BCRYPT_PREFIX = /^\$2[aby]\$\d{2}\$/;
const CURRENT_PREFIX = ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, ''].join('$');

function derive(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, { ...options, maxmem: MAX_MEMORY }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

@Injectable()
export class PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const key = await derive(password, salt, KEY_LENGTH, PARAMS);
    return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), key.toString('base64')].join('$');
  }

  /** Constant-time comparison; returns false for malformed hashes instead of throwing. */
  async verify(password: string, stored: string): Promise<boolean> {
    if (BCRYPT_PREFIX.test(stored)) return bcrypt.compare(password, stored);

    const parts = stored.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

    const [, n, r, p, saltB64, keyB64] = parts;
    const expected = Buffer.from(keyB64, 'base64');
    if (expected.length === 0) return false;

    const actual = await derive(password, Buffer.from(saltB64, 'base64'), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return timingSafeEqual(actual, expected);
  }

  /** True for hashes made with another algorithm or older parameters. */
  needsRehash(stored: string): boolean {
    return !stored.startsWith(CURRENT_PREFIX);
  }
}
