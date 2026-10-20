import { Body, Controller, Get, Global, INestApplication, Module, Post, Query } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Type } from 'class-transformer';
import { IsInt, IsString, Max, MinLength } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { BusinessRuleError, PaginationQueryDto, toPaginated } from '../src/common';
import { CoreModule } from '../src/core/core.module';
import { configureApp } from '../src/core/configure-app';

/*
 * Exercises the platform layer over real HTTP: global prefix, request ids,
 * validation, the single error format and health checks. The database is
 * replaced by a fake so the test needs no MySQL.
 */

class CreateThingDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Max(2035)
  year!: number;
}

@Controller('things')
class ThingsController {
  @Get()
  list(@Query() query: PaginationQueryDto) {
    return toPaginated([{ id: 1 }], 1, query);
  }

  @Post()
  create(@Body() dto: CreateThingDto) {
    return dto;
  }

  @Get('rule')
  rule() {
    throw new BusinessRuleError('A record for this year already exists', 'POPULATION_DUPLICATE_YEAR');
  }

  @Get('crash')
  crash() {
    throw new Error('connect ECONNREFUSED 10.0.0.5:3306');
  }
}

const fakeDataSource = { query: jest.fn() };

@Global()
@Module({ providers: [{ provide: DataSource, useValue: fakeDataSource }], exports: [DataSource] })
class FakeDatabaseModule {}

describe('Core platform (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      LOG_LEVEL: 'error',
      DB_HOST: 'localhost',
      DB_USERNAME: 'test',
      DB_PASSWORD: 'test',
      DB_DATABASE: 'test',
    });

    const moduleRef = await Test.createTestingModule({
      imports: [FakeDatabaseModule, CoreModule],
      controllers: [ThingsController],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves routes under /api/v1 and returns the list envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/things?page=2&limit=5').expect(200);

    expect(res.body).toEqual({ data: [{ id: 1 }], meta: { page: 2, limit: 5, totalItems: 1, totalPages: 1 } });
  });

  it('generates a request id, or reuses a safe incoming one', async () => {
    const generated = await request(app.getHttpServer()).get('/api/v1/things');
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

    const reused = await request(app.getHttpServer()).get('/api/v1/things').set('X-Request-Id', 'trace-42');
    expect(reused.headers['x-request-id']).toBe('trace-42');

    const unsafe = await request(app.getHttpServer()).get('/api/v1/things').set('X-Request-Id', 'bad id with spaces');
    expect(unsafe.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns field-level validation errors in the single error format', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/things')
      .set('X-Request-Id', 'val-1')
      .send({ name: 'A', year: 3000, isAdmin: true })
      .expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, error: 'VALIDATION_FAILED', requestId: 'val-1', path: '/api/v1/things' });
    expect(res.body.details.map((d: { field: string }) => d.field)).toEqual(expect.arrayContaining(['name', 'year', 'isAdmin']));
  });

  it('validates pagination query parameters', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/things?limit=500').expect(400);

    expect(res.body.details).toContainEqual(expect.objectContaining({ field: 'limit' }));
  });

  it('maps domain errors to their status and code', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/things/rule').expect(422);

    expect(res.body).toMatchObject({ error: 'POPULATION_DUPLICATE_YEAR', message: 'A record for this year already exists' });
  });

  it('hides internal details of unexpected errors', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/things/crash').expect(500);

    expect(res.body).toMatchObject({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
  });

  it('uses the same format for unknown routes and malformed JSON', async () => {
    const missing = await request(app.getHttpServer()).get('/api/v1/nope').expect(404);
    expect(missing.body).toMatchObject({ statusCode: 404, error: 'NOT_FOUND' });
    expect(missing.body.requestId).toBeDefined();

    const malformed = await request(app.getHttpServer())
      .post('/api/v1/things')
      .set('Content-Type', 'application/json')
      .send('{"name": ')
      .expect(400);
    expect(malformed.body).toMatchObject({ statusCode: 400, error: 'BAD_REQUEST' });
    expect(malformed.body.requestId).toBeDefined();
  });

  it('keeps health checks outside the versioned prefix', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    await request(app.getHttpServer()).get('/api/v1/health').expect(404);
  });

  it('reports readiness from the database', async () => {
    fakeDataSource.query.mockResolvedValueOnce([{ 1: 1 }]);
    await request(app.getHttpServer()).get('/health/ready').expect(200);

    fakeDataSource.query.mockRejectedValueOnce(new Error('down'));
    const res = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(res.body).toMatchObject({ error: 'SERVICE_UNAVAILABLE', message: 'Database is not reachable' });
  });
});
