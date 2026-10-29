import { Global, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { CoreModule } from '../src/core/core.module';
import { configureApp } from '../src/core/configure-app';
import { DataQualityModule } from '../src/modules/data-quality';
import { DataQualityRepository } from '../src/modules/data-quality/data-quality.repository';

/*
 * The data-quality endpoints over HTTP: permissions, validation of the filters and the response
 * shape. The repository is replaced by a stub; its SQL is checked by running the module against
 * MySQL with the team seed and the large synthetic seed (see docs/api/data-quality.md).
 * A test middleware plays the auth guard's part.
 */

@Global()
@Module({ providers: [{ provide: DataSource, useValue: { query: jest.fn() } }], exports: [DataSource] })
class FakeDatabaseModule {}

const repo = {
  findConflictGroups: jest.fn(async () => [[{ type: 'village-relation', villageId: 1, k1: '1', k2: '7', open: true }], 1]),
  findConflictMembers: jest.fn(async () => [
    { type: 'village-relation', villageId: 1, k1: '1', k2: '7', recordId: 2, value: 9.07, sourceId: 3, sourceTitle: 'Profiles', verificationId: null, verificationStatus: null, auditAction: null, auditUserId: null, auditUserName: null, auditAt: null },
    { type: 'village-relation', villageId: 1, k1: '1', k2: '7', recordId: 10, value: 2, sourceId: 1, sourceTitle: 'Census', verificationId: 5, verificationStatus: 'pending', auditAction: 'create', auditUserId: 4, auditUserName: 'Yousef', auditAt: '2026-10-29T20:00:00.000Z' },
  ]),
  countOpenConflicts: jest.fn(async () => 1),
  findIssues: jest.fn(async () => [[{ check: 'self-relation', villageId: 6, recordType: 'village-relation', recordId: 11, details: { relatedVillageId: 6 } }], 1]),
  countIssues: jest.fn(async () => 0),
  findIncomplete: jest.fn(async () => [[], 0]),
  countMissing: jest.fn(async () => ({ total: 8, complete: 7, missing: { coordinates: 0, governorate: 0, elevation: 1, landArea: 1, population: 0, history: 0 } })),
  villageNames: jest.fn(async () => new Map([[1, 'سنجل'], [6, 'عقربا']])),
};

describe('Data quality (e2e)', () => {
  let app: INestApplication<App>;
  const as = (user: string) => ({ 'x-test-user': user });

  beforeAll(async () => {
    Object.assign(process.env, { NODE_ENV: 'test', LOG_LEVEL: 'error', DB_HOST: 'localhost', DB_USERNAME: 'test', DB_PASSWORD: 'test', DB_DATABASE: 'test' });
    const moduleRef = await Test.createTestingModule({ imports: [FakeDatabaseModule, CoreModule, DataQualityModule] })
      .overrideProvider(DataQualityRepository)
      .useValue(repo)
      .compile();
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

  afterAll(() => app?.close());

  it('401 without a user; 403 for contributors', async () => {
    await request(app.getHttpServer()).get('/api/v1/data-quality/summary').expect(401);
    const res = await request(app.getHttpServer()).get('/api/v1/data-quality/conflicts').set(as('4:contributor')).expect(403);
    expect(res.body.message).toBe('Your role does not allow read on data-quality');
  });

  it('reviewers see conflicts with every value, its source, review status and who entered it', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/data-quality/conflicts?type=village-relation&villageId=1').set(as('3:reviewer')).expect(200);
    expect(repo.findConflictGroups).toHaveBeenLastCalledWith(['village-relation'], 1, 'open', expect.objectContaining({ page: 1, limit: 20 }));
    expect(res.body.meta).toEqual({ page: 1, limit: 20, totalItems: 1, totalPages: 1 });
    expect(res.body.data[0]).toMatchObject({
      type: 'village-relation',
      village: { id: 1, name: 'سنجل' },
      key: { villageId: 1, relatedVillageId: 7 },
      field: 'distanceKm',
      open: true,
    });
    expect(res.body.data[0].values[1]).toEqual({
      recordId: 10,
      value: 2,
      source: { id: 1, title: 'Census' },
      verification: { id: 5, status: 'pending' },
      lastChange: { action: 'create', userId: 4, userName: 'Yousef', at: '2026-10-29T20:00:00.000Z' },
    });
  });

  it('editors see issues and gaps', async () => {
    const issues = await request(app.getHttpServer()).get('/api/v1/data-quality/issues?check=self-relation').set(as('2:editor')).expect(200);
    expect(issues.body.data[0]).toMatchObject({ check: 'self-relation', village: { id: 6, name: 'عقربا' }, message: 'A village is listed as near itself' });

    await request(app.getHttpServer()).get('/api/v1/data-quality/incomplete?missing=elevation,landArea&governorateId=6').set(as('2:editor')).expect(200);
    expect(repo.findIncomplete).toHaveBeenLastCalledWith(['elevation', 'landArea'], 6, expect.anything());
  });

  it('summary', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/data-quality/summary').set(as('1:admin')).expect(200);
    expect(res.body).toMatchObject({ villages: { total: 8, complete: 7 }, missing: { elevation: 1 } });
  });

  it('400 for unknown filters and values', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/data-quality/conflicts?type=landmark&status=closed&villageId=0')
      .set(as('3:reviewer'))
      .expect(400);
    expect(res.body.details.map((d: { field: string }) => d.field).sort()).toEqual(['status', 'type', 'villageId']);
    await request(app.getHttpServer()).get('/api/v1/data-quality/incomplete?missing=elevation,foo').set(as('3:reviewer')).expect(400);
    await request(app.getHttpServer()).get('/api/v1/data-quality/issues?check=everything').set(as('3:reviewer')).expect(400);
  });
});
