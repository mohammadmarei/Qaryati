import { Global, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { CoreModule } from '../src/core/core.module';
import { configureApp } from '../src/core/configure-app';
import { AuthModule } from '../src/modules/auth';
import { UsersRepository } from '../src/modules/users/users.repository';
import { fakeDataSource, FakeUsersRepository } from './support/fake-users.repository';

/*
 * Rate limiting with deliberately small limits. A separate file (and so a
 * separate app and configuration) keeps these limits away from other tests.
 */

@Global()
@Module({ providers: [{ provide: DataSource, useValue: fakeDataSource }], exports: [DataSource] })
class FakeDatabaseModule {}

describe('Rate limiting (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      LOG_LEVEL: 'error',
      DB_HOST: 'localhost',
      DB_USERNAME: 'test',
      DB_PASSWORD: 'test',
      DB_DATABASE: 'test',
      RATE_LIMIT_ENABLED: 'true',
      RATE_LIMIT_TTL: '60',
      RATE_LIMIT_MAX: '8',
      AUTH_RATE_LIMIT_MAX: '3',
    });

    const moduleRef = await Test.createTestingModule({ imports: [FakeDatabaseModule, CoreModule, AuthModule] })
      .overrideProvider(UsersRepository)
      .useValue(new FakeUsersRepository())
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('limits login attempts more strictly than other endpoints', async () => {
    const attempt = () => http().post('/api/v1/auth/login').send({ email: 'a@example.com', password: 'guess' });
    for (let i = 0; i < 3; i++) await attempt().expect(401);

    const res = await attempt().expect(429);
    expect(res.body).toMatchObject({ statusCode: 429, error: 'TOO_MANY_REQUESTS' });
    expect(res.body.requestId).toBeDefined();
    expect(res.headers['retry-after-auth']).toBeDefined();
  });

  it('applies the default limit everywhere else, but never to health checks', async () => {
    // Limits are counted per client and per route (default limit 8).
    for (let i = 0; i < 8; i++) await http().get('/api/v1/auth/me').expect(401);
    await http().get('/api/v1/auth/me').expect(429);

    for (let i = 0; i < 12; i++) await http().get('/health').expect(200);
  });
});
