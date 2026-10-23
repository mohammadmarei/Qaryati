import { Global, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { CoreModule } from '../src/core/core.module';
import { configureApp } from '../src/core/configure-app';
import { GeoProviderModule } from '../src/modules/geo-provider';

/*
 * The geo endpoints over real HTTP, against a local stand-in for the external
 * provider (a small HTTP server that speaks the Open-Meteo format). This
 * exercises the real fetch, timeout, retry, cache and circuit breaker without
 * depending on the internet. A test middleware plays the auth guard's part.
 */

type Mode = 'ok' | 'slow' | 'error';

// The health checks in CoreModule need a DataSource; these tests do not touch the database.
@Global()
@Module({ providers: [{ provide: DataSource, useValue: { query: jest.fn() } }], exports: [DataSource] })
class FakeDatabaseModule {}

describe('Geo provider (e2e)', () => {
  let app: INestApplication<App>;
  let provider: Server;
  let mode: Mode = 'ok';
  let calls: string[] = [];

  const USER = { 'x-test-user': '4:contributor' };

  beforeAll(async () => {
    provider = createServer((req, res) => {
      calls.push(req.url ?? '');
      const reply = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (mode === 'error') return reply(500, { error: true, reason: 'down' });
      if (mode === 'slow') return void setTimeout(() => reply(200, { results: [] }), 500);

      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/v1/search') {
        return reply(200, {
          results: [
            { id: 1, name: 'لفتا', latitude: 31.7955, longitude: 35.196, elevation: 680, feature_code: 'PPLQ', country_code: 'IL', admin1: 'القدس' },
            { id: 2, name: 'Lifta', latitude: 45.1, longitude: 12.3, feature_code: 'PPL', country_code: 'IT' },
          ],
        });
      }
      if (url.pathname === '/v1/elevation') {
        const lats = (url.searchParams.get('latitude') ?? '').split(',');
        return reply(200, { elevation: lats.map(() => 712) });
      }
      reply(404, { error: true });
    });
    await new Promise<void>((r) => provider.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;

    Object.assign(process.env, {
      NODE_ENV: 'test',
      LOG_LEVEL: 'error',
      DB_HOST: 'localhost',
      DB_USERNAME: 'test',
      DB_PASSWORD: 'test',
      DB_DATABASE: 'test',
      GEO_GEOCODING_URL: `${base}/v1/search`,
      GEO_ELEVATION_URL: `${base}/v1/elevation`,
      GEO_TIMEOUT_MS: '150',
      GEO_RETRIES: '1',
      GEO_RETRY_DELAY_MS: '10',
      GEO_CIRCUIT_THRESHOLD: '2',
      GEO_CIRCUIT_COOLDOWN: '60',
    });

    const moduleRef = await Test.createTestingModule({ imports: [FakeDatabaseModule, CoreModule, GeoProviderModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.use((req: Request, _res: Response, next: NextFunction) => {
      const header = req.header('x-test-user');
      if (header) {
        const [id, roles] = header.split(':');
        (req as Request & { user?: unknown }).user = { id: Number(id), roles: roles.split(',') };
      }
      next();
    });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    provider.closeAllConnections();
    await new Promise((r) => provider.close(r));
  });

  beforeEach(() => {
    mode = 'ok';
    calls = [];
  });

  it('needs a signed-in user', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geo/places?q=Lifta').expect(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });

  it('finds a village and keeps only places inside historic Palestine', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geo/places?q=لفتا&limit=5').set(USER).expect(200);
    expect(res.body).toMatchObject({ provider: 'open-meteo', cached: false });
    expect(res.body.places).toEqual([
      expect.objectContaining({ name: 'لفتا', latitude: 31.7955, longitude: 35.196, elevationM: 680, region: 'القدس' }),
    ]);
    const sent = new URL(calls[0], 'http://x').searchParams;
    expect(sent.get('name')).toBe('لفتا');
    expect(sent.get('language')).toBe('ar');
  });

  it('answers the same search from the cache without calling the provider', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geo/places?q=%D9%84%D9%81%D8%AA%D8%A7&limit=5').set(USER).expect(200);
    expect(res.body.cached).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it('returns the elevation of a point, then serves it from the cache', async () => {
    const first = await request(app.getHttpServer()).get('/api/v1/geo/elevation?lat=31.7955&lng=35.196').set(USER).expect(200);
    expect(first.body).toEqual({ provider: 'open-meteo', cached: false, latitude: 31.7955, longitude: 35.196, elevationM: 712 });
    const second = await request(app.getHttpServer()).get('/api/v1/geo/elevation?lat=31.7955&lng=35.196').set(USER).expect(200);
    expect(second.body.cached).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it('400 for invalid input, before any call to the provider', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geo/elevation?lat=95&lng=abc').set(USER).expect(400);
    expect(res.body.details.map((d: { field: string }) => d.field).sort()).toEqual(['lat', 'lng']);
    await request(app.getHttpServer()).get('/api/v1/geo/places?q=x').set(USER).expect(400);
    expect(calls).toHaveLength(0);
  });

  it('gives up on a slow provider after the timeout and one retry: 503', async () => {
    mode = 'slow';
    const started = Date.now();
    const res = await request(app.getHttpServer()).get('/api/v1/geo/elevation?lat=32.1&lng=35.2').set(USER).expect(503);
    expect(res.body).toMatchObject({ error: 'GEO_PROVIDER_UNAVAILABLE', statusCode: 503 });
    expect(calls).toHaveLength(2);
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('after repeated failures skips the provider and answers 503 at once', async () => {
    mode = 'error';
    await request(app.getHttpServer()).get('/api/v1/geo/elevation?lat=32.2&lng=35.2').set(USER).expect(503);
    expect(calls).toHaveLength(2);
    const status = await request(app.getHttpServer()).get('/api/v1/geo/status').set(USER).expect(200);
    expect(status.body.circuit).toBe('open');

    calls = [];
    const res = await request(app.getHttpServer()).get('/api/v1/geo/elevation?lat=32.3&lng=35.2').set(USER).expect(503);
    expect(res.body.message).toMatch(/temporarily skipped/);
    expect(calls).toHaveLength(0);
  });

  it('cached answers keep working while the provider is skipped', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geo/elevation?lat=31.7955&lng=35.196').set(USER).expect(200);
    expect(res.body).toMatchObject({ cached: true, elevationM: 712 });
  });
});
