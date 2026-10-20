import { Global, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { CoreModule } from '../src/core/core.module';
import { configureApp } from '../src/core/configure-app';
import { AuthModule } from '../src/modules/auth';
import { PasswordHasher } from '../src/modules/users';
import { UsersRepository } from '../src/modules/users/users.repository';
import { fakeDataSource, FakeUsersRepository } from './support/fake-users.repository';

/*
 * Sign-up, sign-in, token checks and admin-only user management over real
 * HTTP, using the real AuthModule wiring (global guards, JWT, throttler).
 * Only the users repository is replaced by an in-memory fake.
 */

@Global()
@Module({ providers: [{ provide: DataSource, useValue: fakeDataSource }], exports: [DataSource] })
class FakeDatabaseModule {}

const SECRET = process.env.JWT_SECRET!;
const ADMIN = { email: 'admin@qaryati.test', password: 'admin-password-123' };

describe('Auth and users (e2e)', () => {
  let app: INestApplication<App>;
  let users: FakeUsersRepository;
  let adminToken: string;

  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const login = (email: string, password: string) => http().post('/api/v1/auth/login').send({ email, password });

  beforeAll(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      LOG_LEVEL: 'error',
      DB_HOST: 'localhost',
      DB_USERNAME: 'test',
      DB_PASSWORD: 'test',
      DB_DATABASE: 'test',
      RATE_LIMIT_ENABLED: 'false',
      CORS_ORIGINS: 'http://localhost:5173',
    });

    users = new FakeUsersRepository();
    const adminId = await users.create({ email: ADMIN.email, fullName: 'Admin', passwordHash: await new PasswordHasher().hash(ADMIN.password) });
    await users.setRoles(adminId, ['admin']);

    const moduleRef = await Test.createTestingModule({ imports: [FakeDatabaseModule, CoreModule, AuthModule] })
      .overrideProvider(UsersRepository)
      .useValue(users)
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    adminToken = (await login(ADMIN.email, ADMIN.password).expect(200)).body.accessToken;
  });

  afterAll(() => app.close());

  describe('register', () => {
    it('creates a contributor and returns a token, never the password hash', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ email: '  Layla@Example.COM ', fullName: 'Layla Haddad', password: 'olive-tree-1948' })
        .expect(201);

      expect(res.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600, user: { email: 'layla@example.com', roles: ['contributor'], enabled: true } });
      expect(res.body.accessToken.split('.')).toHaveLength(3);
      expect(JSON.stringify(res.body)).not.toMatch(/scrypt|password/i);
    });

    it('ignores attempts to choose a role', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ email: 'sneaky@example.com', fullName: 'Sneaky', password: 'long-enough-pass', roles: ['admin'] })
        .expect(400);
      expect(res.body.details).toContainEqual(expect.objectContaining({ field: 'roles' }));
    });

    it('rejects a duplicate email (case-insensitive) with 409', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ email: 'LAYLA@example.com', fullName: 'Another Layla', password: 'another-password' })
        .expect(409);
      expect(res.body.error).toBe('USER_EMAIL_TAKEN');
    });

    it('validates email and password strength', async () => {
      const res = await http().post('/api/v1/auth/register').send({ email: 'not-an-email', fullName: 'X Y', password: 'short' }).expect(400);
      expect(res.body.details.map((d: { field: string }) => d.field)).toEqual(expect.arrayContaining(['email', 'password']));
    });
  });

  describe('login', () => {
    it('signs in with the right password', async () => {
      const res = await login('layla@example.com', 'olive-tree-1948').expect(200);
      expect(res.body.user.roles).toEqual(['contributor']);
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      const wrong = await login('layla@example.com', 'wrong-password').expect(401);
      const unknown = await login('nobody@example.com', 'wrong-password').expect(401);
      expect(wrong.body.error).toBe('INVALID_CREDENTIALS');
      expect(unknown.body.error).toBe(wrong.body.error);
      expect(unknown.body.message).toBe(wrong.body.message);
    });
  });

  describe('tokens', () => {
    it('returns the current user from GET /auth/me', async () => {
      const token = (await login('layla@example.com', 'olive-tree-1948')).body.accessToken;
      const res = await http().get('/api/v1/auth/me').set(bearer(token)).expect(200);
      expect(res.body).toMatchObject({ email: 'layla@example.com', fullName: 'Layla Haddad' });
    });

    it('requires a token for /auth/me', async () => {
      const res = await http().get('/api/v1/auth/me').expect(401);
      expect(res.body).toMatchObject({ statusCode: 401, error: 'UNAUTHORIZED' });
    });

    it('rejects expired, tampered, foreign and unsigned tokens', async () => {
      const claims = { sub: 1, roles: ['admin'] };
      const options = { issuer: 'qaryati', audience: 'qaryati-api' };

      const expired = jwt.sign(claims, SECRET, { ...options, expiresIn: -10 });
      expect((await http().get('/api/v1/auth/me').set(bearer(expired)).expect(401)).body.error).toBe('TOKEN_EXPIRED');

      const [header, , signature] = adminToken.split('.');
      const forgedPayload = Buffer.from(JSON.stringify({ ...claims, sub: 999 })).toString('base64url');
      const tampered = `${header}.${forgedPayload}.${signature}`;
      const otherSecret = jwt.sign(claims, 'some-other-secret-that-is-long-enough!!', options);
      const wrongAudience = jwt.sign(claims, SECRET, { issuer: 'qaryati', audience: 'someone-else' });
      const unsigned = jwt.sign(claims, '', { ...options, algorithm: 'none' });

      for (const token of [tampered, otherSecret, wrongAudience, unsigned, 'not-a-jwt']) {
        const res = await http().get('/api/v1/auth/me').set(bearer(token)).expect(401);
        expect(res.body.error).toBe('INVALID_TOKEN');
      }
    });

    it('rejects a bad token even on a public endpoint', async () => {
      await http().post('/api/v1/auth/login').set(bearer('garbage')).send(ADMIN).expect(401);
      await http().get('/api/v1/auth/me').set('Authorization', 'Basic abc').expect(401);
    });
  });

  describe('user management (admin only)', () => {
    let contributorToken: string;
    let laylaId: number;

    beforeAll(async () => {
      const res = await login('layla@example.com', 'olive-tree-1948');
      contributorToken = res.body.accessToken;
      laylaId = res.body.user.id;
    });

    it('returns 401 without a token and 403 for non-admins', async () => {
      await http().get('/api/v1/users').expect(401);
      const res = await http().get('/api/v1/users').set(bearer(contributorToken)).expect(403);
      expect(res.body.error).toBe('FORBIDDEN');
    });

    it('lists users for admins in the list envelope', async () => {
      const res = await http().get('/api/v1/users?role=contributor').set(bearer(adminToken)).expect(200);
      expect(res.body.meta).toMatchObject({ page: 1, totalItems: 1 });
      expect(res.body.data[0]).toMatchObject({ email: 'layla@example.com' });
      expect(res.body.data[0]).not.toHaveProperty('passwordHash');
    });

    it('rejects unknown sort fields', async () => {
      await http().get('/api/v1/users?sort=passwordHash').set(bearer(adminToken)).expect(400);
    });

    it('lets an admin create an account with roles', async () => {
      const res = await http()
        .post('/api/v1/users')
        .set(bearer(adminToken))
        .send({ email: 'reviewer@example.com', fullName: 'Rami Reviewer', password: 'reviewer-pass-1', roles: ['reviewer'] })
        .expect(201);
      expect(res.body.roles).toEqual(['reviewer']);

      const bad = await http()
        .post('/api/v1/users')
        .set(bearer(adminToken))
        .send({ email: 'x@example.com', fullName: 'X Y', password: 'long-enough-1', roles: ['superuser'] })
        .expect(400);
      expect(bad.body.details).toContainEqual(expect.objectContaining({ field: 'roles' }));
    });

    it('applies role changes to existing tokens immediately', async () => {
      await http().patch(`/api/v1/users/${laylaId}/roles`).set(bearer(adminToken)).send({ roles: ['editor'] }).expect(200);

      // Same token as before: roles are reloaded on every request.
      const me = await http().get('/api/v1/auth/me').set(bearer(contributorToken)).expect(200);
      expect(me.body.roles).toEqual(['editor']);
    });

    it('blocks disabled accounts at login and on existing tokens', async () => {
      await http().patch(`/api/v1/users/${laylaId}/status`).set(bearer(adminToken)).send({ enabled: false }).expect(200);

      expect((await login('layla@example.com', 'olive-tree-1948').expect(403)).body.error).toBe('ACCOUNT_DISABLED');
      expect((await http().get('/api/v1/auth/me').set(bearer(contributorToken)).expect(403)).body.error).toBe('ACCOUNT_DISABLED');

      await http().patch(`/api/v1/users/${laylaId}/status`).set(bearer(adminToken)).send({ enabled: true }).expect(200);
      await login('layla@example.com', 'olive-tree-1948').expect(200);
    });

    it('never removes or disables the last admin', async () => {
      const adminId = 1;
      const demote = await http().patch(`/api/v1/users/${adminId}/roles`).set(bearer(adminToken)).send({ roles: ['editor'] }).expect(422);
      expect(demote.body.error).toBe('LAST_ADMIN');

      const disable = await http().patch(`/api/v1/users/${adminId}/status`).set(bearer(adminToken)).send({ enabled: false }).expect(422);
      expect(disable.body.error).toBe('LAST_ADMIN');
    });

    it('returns 404 for an unknown user', async () => {
      const res = await http().patch('/api/v1/users/9999/status').set(bearer(adminToken)).send({ enabled: false }).expect(404);
      expect(res.body.error).toBe('USER_NOT_FOUND');
    });
  });

  describe('CORS', () => {
    it('allows configured origins only', async () => {
      const allowed = await http().options('/api/v1/auth/login').set('Origin', 'http://localhost:5173').set('Access-Control-Request-Method', 'POST');
      expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

      const blocked = await http().options('/api/v1/auth/login').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
      expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
