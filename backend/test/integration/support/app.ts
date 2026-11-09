import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { configureApp } from '../../../src/core/configure-app';

/** The demo accounts of qaryati_seed.sql, one per role. */
export const ACCOUNTS = {
  admin: { email: 'admin@qaryati.test', password: 'admin-demo-2026' },
  editor: { email: 'editor@qaryati.test', password: 'editor-demo-2026' },
  reviewer: { email: 'reviewer@qaryati.test', password: 'reviewer-demo-2026' },
  contributor: { email: 'contributor@qaryati.test', password: 'contributor-demo-2026' },
} as const;
export type Role = keyof typeof ACCOUNTS;

/**
 * The real application (AppModule, as main.ts builds it) on the test MySQL: real repositories, raw SQL,
 * migrations, transactions, JWT login and permission guards. Nothing is faked.
 *
 *   let api: IntegrationApp;
 *   beforeAll(async () => (api = await startApp()));
 *   afterAll(() => api.close());
 */
export async function startApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication<App> = moduleRef.createNestApplication();
  configureApp(app);
  // Listen once on a free port. Given a server that is not listening, supertest opens and closes it
  // around each request, which breaks requests that overlap (for example a login inside another call).
  await app.listen(0, '127.0.0.1');

  const db = app.get(DataSource);
  const tokens = new Map<Role, string>();

  async function token(role: Role): Promise<string> {
    const cached = tokens.get(role);
    if (cached) return cached;
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login').send(ACCOUNTS[role]).expect(200);
    tokens.set(role, res.body.accessToken as string);
    return res.body.accessToken as string;
  }

  return {
    app,
    db,
    http: () => request(app.getHttpServer()),
    /** `Authorization` header value for a seeded account. */
    auth: async (role: Role) => `Bearer ${await token(role)}`,
    /** Runs SQL directly, to check what the API really stored. */
    sql: <T = Record<string, unknown>>(query: string, params: unknown[] = []) =>
      db.query(query, params) as Promise<T[]>,
    close: () => app.close(),
  };
}

export type IntegrationApp = Awaited<ReturnType<typeof startApp>>;

/** A suffix that keeps names unique across runs against the same database. */
export const unique = (): string => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
