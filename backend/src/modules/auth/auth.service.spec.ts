import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { DataSource } from 'typeorm';
import { FakeUsersRepository } from '../../../test/support/fake-users.repository';
import type { AppConfigService } from '../../core/config/app-config.service';
import { PasswordHasher } from '../users/password-hasher';
import type { UsersRepository } from '../users/users.repository';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const options = { issuer: 'qaryati', audience: 'qaryati-api' };
  const jwt = new JwtService({ secret: 'unit-test-secret-unit-test-secret-1234', signOptions: { expiresIn: 3600, ...options }, verifyOptions: options });
  const config = { auth: { jwtExpiresInSeconds: 3600 } } as AppConfigService;
  const dataSource = { transaction: (fn: (m: unknown) => unknown) => fn({}) } as unknown as DataSource;

  let repo: FakeUsersRepository;
  let hasher: PasswordHasher;
  let auth: AuthService;

  beforeEach(() => {
    repo = new FakeUsersRepository();
    hasher = new PasswordHasher();
    const users = new UsersService(dataSource, repo as unknown as UsersRepository, hasher);
    auth = new AuthService(users, hasher, jwt, config);
  });

  it('registers contributors and issues a token carrying the user id and roles', async () => {
    const res = await auth.register({ email: 'Omar@Example.com', fullName: 'Omar', password: 'olive-grove-77' });
    expect(res.user).toMatchObject({ email: 'omar@example.com', roles: ['contributor'] });

    const claims = await jwt.verifyAsync(res.accessToken);
    expect(claims).toMatchObject({ sub: res.user.id, roles: ['contributor'], iss: 'qaryati', aud: 'qaryati-api' });
    expect(claims.exp - claims.iat).toBe(3600);
  });

  it('still runs a password hash when the email is unknown (no timing shortcut)', async () => {
    const verify = jest.spyOn(hasher, 'verify');
    await expect(auth.login({ email: 'ghost@example.com', password: 'whatever-123' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('only reveals that an account is disabled to someone who knows the password', async () => {
    const { user } = await auth.register({ email: 'omar@example.com', fullName: 'Omar', password: 'olive-grove-77' });
    await repo.setEnabled(user.id, false);

    await expect(auth.login({ email: 'omar@example.com', password: 'wrong-password' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(auth.login({ email: 'omar@example.com', password: 'olive-grove-77' })).rejects.toMatchObject({ code: 'ACCOUNT_DISABLED' });
  });

  it('authenticates tokens against the current account state', async () => {
    const { user, accessToken } = await auth.register({ email: 'omar@example.com', fullName: 'Omar', password: 'olive-grove-77' });
    await repo.setRoles(user.id, ['reviewer']);
    expect((await auth.authenticate(accessToken)).roles).toEqual(['reviewer']);

    repo.rows.delete(user.id);
    await expect(auth.authenticate(accessToken)).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('signs in seeded users with bcrypt hashes and upgrades them to scrypt', async () => {
    const id = await repo.create({ email: 'seed@example.com', fullName: 'Seed', passwordHash: await bcrypt.hash('seeded-password', 4) });
    await repo.setRoles(id, ['admin']);

    const res = await auth.login({ email: 'seed@example.com', password: 'seeded-password' });
    expect(res.user.roles).toEqual(['admin']);
    expect(repo.rows.get(id)!.passwordHash).toMatch(/^scrypt\$16384\$/);

    await expect(auth.login({ email: 'seed@example.com', password: 'seeded-password' })).resolves.toBeDefined();
  });
});
