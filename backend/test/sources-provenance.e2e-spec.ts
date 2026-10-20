import { Global, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { CoreModule } from '../src/core/core.module';
import { AuditLogService } from '../src/modules/audit-log/audit-log.service';
import { AuditLogsController } from '../src/modules/audit-log/audit-logs.controller';
import { AuditLogsRepository } from '../src/modules/audit-log/audit-logs.repository';
import type { AuditLog } from '../src/modules/audit-log/entities/audit-log.entity';
import { configureApp } from '../src/core/configure-app';
import type { Source } from '../src/modules/sources-provenance/entities/source.entity';
import type { Verification } from '../src/modules/sources-provenance/entities/verification.entity';
import { PermissionsController } from '../src/modules/sources-provenance/permissions/permissions.controller';
import { PermissionsGuard } from '../src/modules/sources-provenance/permissions/permissions.guard';
import { SourcesController } from '../src/modules/sources-provenance/sources/sources.controller';
import { SourcesRepository } from '../src/modules/sources-provenance/sources/sources.repository';
import { SourcesService } from '../src/modules/sources-provenance/sources/sources.service';
import { VerificationService } from '../src/modules/sources-provenance/verification/verification.service';
import { VerificationsController } from '../src/modules/sources-provenance/verification/verifications.controller';
import { VerificationsRepository } from '../src/modules/sources-provenance/verification/verifications.repository';

/*
 * Sources, verification, permissions and the audit log over real HTTP: routing, the
 * permission guard (401/403), validation, the error format and the review
 * workflow. Repositories are in-memory fakes, so no MySQL is needed; the SQL
 * itself is covered by running the module against MySQL.
 *
 * A test middleware plays the auth guard's part, so no tokens are needed:
 * it reads `x-test-user: <id>:<role>[,<role>]` and sets `request.user`
 * exactly as the auth contract (AuthenticatedUser) describes.
 */

class FakeSourcesRepository {
  rows = new Map<number, Source>();
  usage: Record<string, number> = {};
  private nextId = 1;

  async findById(id: number) {
    return this.rows.get(id) ?? null;
  }
  async findPage(filter: { q?: string; type?: string }, page: { page: number; limit: number }) {
    let all = [...this.rows.values()];
    if (filter.type) all = all.filter((s) => s.source_type === filter.type);
    if (filter.q) all = all.filter((s) => s.title.toLowerCase().includes(filter.q!.toLowerCase()));
    return [all.slice((page.page - 1) * page.limit, page.page * page.limit), all.length] as [Source[], number];
  }
  async findDuplicate(f: Source, excludeId?: number) {
    return (
      [...this.rows.values()].find(
        (s) =>
          s.id !== excludeId &&
          s.title.toLowerCase() === f.title.toLowerCase() &&
          s.publication_date === f.publication_date &&
          s.author === f.author &&
          s.organization === f.organization,
      ) ?? null
    );
  }
  async countReferences() {
    return { ...this.usage };
  }
  create(fields: Partial<Source>) {
    return { author: null, organization: null, url: null, reference: null, publication_date: null, accessed_at: null, notes_ar: null, notes_eng: null, ...fields } as Source;
  }
  async save(s: Source) {
    if (!s.id) Object.assign(s, { id: this.nextId++, created_at: new Date() });
    this.rows.set(s.id, s);
    return s;
  }
  async delete(id: number) {
    this.rows.delete(id);
  }
}

class FakeVerificationsRepository {
  rows = new Map<number, Verification>();
  private nextId = 1;

  async findById(id: number) {
    return this.rows.get(id) ?? null;
  }
  async findFor(type: string, id: number) {
    return [...this.rows.values()].find((v) => v.entity_type === type && v.entity_id === id) ?? null;
  }
  async findManyFor(type: string, ids: number[]) {
    return [...this.rows.values()].filter((v) => v.entity_type === type && ids.includes(v.entity_id));
  }
  async findPage(filter: { status?: string }) {
    const all = [...this.rows.values()].filter((v) => !filter.status || v.status === filter.status);
    return [all, all.length] as [Verification[], number];
  }
  create(fields: Partial<Verification>) {
    return { status: 'pending', notes: null, verified_by: null, verified_at: null, ...fields } as Verification;
  }
  async save(v: Verification) {
    if (!v.id) v.id = this.nextId++;
    this.rows.set(v.id, v);
    return v;
  }
  async deleteFor(type: string, id: number) {
    for (const v of this.rows.values()) if (v.entity_type === type && v.entity_id === id) this.rows.delete(v.id);
  }
}

class FakeAuditLogsRepository {
  rows: AuditLog[] = [];

  async insert(fields: Omit<AuditLog, 'id' | 'created_at'>) {
    const row = { ...fields, id: this.rows.length + 1, created_at: new Date() } as AuditLog;
    this.rows.push(row);
    return row;
  }
  async findById(id: number) {
    return this.rows.find((r) => r.id === id) ?? null;
  }
  async findPage(f: { entityType?: string; entityId?: number; userId?: number; action?: string }) {
    const all = this.rows
      .filter((r) => (!f.entityType || r.entity_type === f.entityType) && (!f.entityId || r.entity_id === f.entityId))
      .filter((r) => (!f.userId || r.users_id === f.userId) && (!f.action || r.action === f.action))
      .reverse();
    return [all, all.length] as [AuditLog[], number];
  }
}

const fakeDataSource = { query: jest.fn(), transaction: (fn: (m: unknown) => unknown) => fn({}) };

@Global()
@Module({ providers: [{ provide: DataSource, useValue: fakeDataSource }], exports: [DataSource] })
class FakeDatabaseModule {}

function fakeAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('x-test-user');
  if (header) {
    const [id, roles] = header.split(':');
    (req as Request & { user?: unknown }).user = { id: Number(id), roles: roles.split(',') };
  }
  next();
}

describe('Sources, verification and permissions (e2e)', () => {
  let app: INestApplication<App>;
  const sourcesRepo = new FakeSourcesRepository();
  const verificationsRepo = new FakeVerificationsRepository();
  const auditRepo = new FakeAuditLogsRepository();

  const as = (user: string) => ({ 'x-test-user': user });
  const ADMIN = as('1:admin');
  const EDITOR = as('2:editor');
  const REVIEWER = as('3:reviewer');
  const CONTRIBUTOR = as('4:contributor');

  const census = { title: 'Census of Palestine 1931', type: 'census', author: 'E. Mills', publicationDate: '1932-01-01' };

  beforeAll(async () => {
    Object.assign(process.env, { NODE_ENV: 'test', LOG_LEVEL: 'error', DB_HOST: 'localhost', DB_USERNAME: 'test', DB_PASSWORD: 'test', DB_DATABASE: 'test' });

    const moduleRef = await Test.createTestingModule({
      imports: [FakeDatabaseModule, CoreModule],
      controllers: [SourcesController, VerificationsController, PermissionsController, AuditLogsController],
      providers: [
        SourcesService,
        VerificationService,
        AuditLogService,
        PermissionsGuard,
        { provide: AuditLogsRepository, useValue: auditRepo },
        { provide: SourcesRepository, useValue: sourcesRepo },
        { provide: VerificationsRepository, useValue: verificationsRepo },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.use(fakeAuth);
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('publishes the permission matrix without authentication', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/permissions').expect(200);
    expect(res.body.roles).toEqual(['admin', 'editor', 'reviewer', 'contributor']);
    expect(res.body.matrix.source.delete).toEqual(['admin']);
  });

  describe('permissions on writes', () => {
    it('401 without a signed-in user, in the standard error format', async () => {
      const res = await request(app.getHttpServer()).post('/api/v1/sources').send(census).expect(401);
      expect(res.body).toMatchObject({ statusCode: 401, error: 'UNAUTHORIZED', path: '/api/v1/sources' });
      expect(res.body.requestId).toBe(res.headers['x-request-id']);
    });

    it('403 when the role cannot create sources', async () => {
      const res = await request(app.getHttpServer()).post('/api/v1/sources').set(REVIEWER).send(census).expect(403);
      expect(res.body).toMatchObject({ error: 'FORBIDDEN', message: 'Your role does not allow create on source' });
    });
  });

  describe('sources', () => {
    let id: number;

    it('400 with field details for an invalid payload', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/sources')
        .set(CONTRIBUTOR)
        .send({ title: 'x', type: 'blog', url: 'not-a-url', isAdmin: true })
        .expect(400);
      expect(res.body.error).toBe('VALIDATION_FAILED');
      expect(res.body.details.map((d: { field: string }) => d.field).sort()).toEqual(['isAdmin', 'title', 'type', 'url']);
    });

    it('400 when neither author nor organization is given', async () => {
      const { author, ...noAuthor } = census;
      void author;
      const res = await request(app.getHttpServer()).post('/api/v1/sources').set(CONTRIBUTOR).send(noAuthor).expect(400);
      expect(res.body.details.map((d: { field: string }) => d.field)).toEqual(['author', 'organization']);
    });

    it('a contributor creates a source; it starts pending review', async () => {
      const res = await request(app.getHttpServer()).post('/api/v1/sources').set(CONTRIBUTOR).send(census).expect(201);
      id = res.body.id;
      expect(res.body).toMatchObject({ title: census.title, type: 'census', author: 'E. Mills', verification: { status: 'pending' } });
    });

    it('409 for the same source registered twice', async () => {
      const res = await request(app.getHttpServer()).post('/api/v1/sources').set(EDITOR).send({ ...census, title: census.title.toUpperCase() }).expect(409);
      expect(res.body.error).toBe('SOURCE_DUPLICATE');
    });

    it('anyone can read sources, with the shared pagination envelope', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/sources?type=census&page=1&limit=10').expect(200);
      expect(res.body.meta).toEqual({ page: 1, limit: 10, totalItems: 1, totalPages: 1 });
      await request(app.getHttpServer()).get(`/api/v1/sources/${id}`).expect(200);
    });

    it('400 for a non-numeric id, 404 for an unknown one', async () => {
      await request(app.getHttpServer()).get('/api/v1/sources/abc').expect(400);
      const res = await request(app.getHttpServer()).get('/api/v1/sources/999').expect(404);
      expect(res.body).toMatchObject({ error: 'NOT_FOUND', message: 'Source 999 not found' });
    });

    it('a contributor cannot edit; an editor can', async () => {
      await request(app.getHttpServer()).patch(`/api/v1/sources/${id}`).set(CONTRIBUTOR).send({ reference: 'p. 12' }).expect(403);
      const res = await request(app.getHttpServer()).patch(`/api/v1/sources/${id}`).set(EDITOR).send({ reference: 'Government of Palestine, 1932' }).expect(200);
      expect(res.body.reference).toBe('Government of Palestine, 1932');
    });

    describe('review workflow', () => {
      let verificationId: number;

      it('the source is in the review queue', async () => {
        const res = await request(app.getHttpServer()).get('/api/v1/verifications?status=pending').set(CONTRIBUTOR).expect(200);
        const entry = res.body.data.find((v: { entityType: string; entityId: number }) => v.entityType === 'source' && v.entityId === id);
        expect(entry).toBeDefined();
        verificationId = entry.id;
      });

      it('only reviewers and admins decide', async () => {
        await request(app.getHttpServer()).patch(`/api/v1/verifications/${verificationId}`).set(EDITOR).send({ status: 'verified' }).expect(403);
      });

      it('a rejection needs a reason', async () => {
        const res = await request(app.getHttpServer()).patch(`/api/v1/verifications/${verificationId}`).set(REVIEWER).send({ status: 'rejected' }).expect(400);
        expect(res.body.details[0]).toMatchObject({ field: 'notes' });
      });

      it('a reviewer verifies; the source shows it', async () => {
        const res = await request(app.getHttpServer()).patch(`/api/v1/verifications/${verificationId}`).set(REVIEWER).send({ status: 'verified' }).expect(200);
        expect(res.body).toMatchObject({ status: 'verified', verifiedBy: 3 });
        const source = await request(app.getHttpServer()).get(`/api/v1/sources/${id}`).expect(200);
        expect(source.body.verification.status).toBe('verified');
      });

      it('a decided record cannot be decided again', async () => {
        const res = await request(app.getHttpServer()).patch(`/api/v1/verifications/${verificationId}`).set(ADMIN).send({ status: 'rejected', notes: 'x' }).expect(422);
        expect(res.body.error).toBe('VERIFICATION_NOT_PENDING');
      });

      it('editing a verified source sends it back to pending', async () => {
        const res = await request(app.getHttpServer()).patch(`/api/v1/sources/${id}`).set(EDITOR).send({ url: 'https://example.org/census-1931' }).expect(200);
        expect(res.body.verification.status).toBe('pending');
      });
    });

    describe('delete', () => {
      it('only admins delete', async () => {
        await request(app.getHttpServer()).delete(`/api/v1/sources/${id}`).set(EDITOR).expect(403);
      });

      it('409 while the source is still cited', async () => {
        sourcesRepo.usage = { 'population-record': 2 };
        const res = await request(app.getHttpServer()).delete(`/api/v1/sources/${id}`).set(ADMIN).expect(409);
        expect(res.body).toMatchObject({ error: 'SOURCE_IN_USE', details: [{ field: 'population-record', messages: ['2 record(s) cite this source'] }] });
        sourcesRepo.usage = {};
      });

      it('204 when unused; the source and its review record are gone', async () => {
        await request(app.getHttpServer()).delete(`/api/v1/sources/${id}`).set(ADMIN).expect(204);
        await request(app.getHttpServer()).get(`/api/v1/sources/${id}`).expect(404);
        expect(await verificationsRepo.findFor('source', id)).toBeNull();
      });
    });

    describe('audit log', () => {
      const history = () => request(app.getHttpServer()).get(`/api/v1/audit-logs?entityType=source&entityId=${id}`).set(REVIEWER).expect(200);

      it('401 without a user; 403 for roles that cannot read it', async () => {
        await request(app.getHttpServer()).get('/api/v1/audit-logs').expect(401);
        const res = await request(app.getHttpServer()).get('/api/v1/audit-logs').set(EDITOR).expect(403);
        expect(res.body.message).toBe('Your role does not allow read on audit-log');
      });

      it('has no endpoint to write or delete entries', async () => {
        await request(app.getHttpServer()).post('/api/v1/audit-logs').set(ADMIN).send({}).expect(404);
        await request(app.getHttpServer()).delete('/api/v1/audit-logs/1').set(ADMIN).expect(404);
      });

      it('shows the whole life of the source, newest first, with who did each step', async () => {
        const res = await history();
        expect(res.body.data.map((e: { action: string; userId: number }) => [e.action, e.userId])).toEqual([
          ['delete', 1],
          ['update', 2],
          ['verify', 3],
          ['update', 2],
          ['create', 4],
        ]);
        expect(res.body.meta).toMatchObject({ totalItems: 5 });
      });

      it('create stores the new source; update stores only what changed', async () => {
        const entries = (await history()).body.data;
        const created = entries[4];
        expect(created).toMatchObject({ oldValue: null, newValue: { title: census.title, author: 'E. Mills' } });
        const edited = entries[1];
        expect(edited).toMatchObject({
          changedFields: ['url'],
          oldValue: { url: null },
          newValue: { url: 'https://example.org/census-1931' },
        });
      });

      it('the review decision is part of the record history', async () => {
        const verify = (await history()).body.data[2];
        expect(verify).toMatchObject({ oldValue: { status: 'pending' }, newValue: { status: 'verified' } });
      });

      it('delete keeps the last version of the source', async () => {
        const deleted = (await history()).body.data[0];
        expect(deleted).toMatchObject({ newValue: null, oldValue: { id, title: census.title, reference: 'Government of Palestine, 1932' } });
      });

      it('rejected requests leave no trace', async () => {
        const res = await request(app.getHttpServer()).get('/api/v1/audit-logs?entityType=source').set(ADMIN).expect(200);
        expect(res.body.data.every((e: { entityId: number }) => e.entityId === id)).toBe(true);
      });

      it('filters by user and action, and reads one entry', async () => {
        const res = await request(app.getHttpServer()).get('/api/v1/audit-logs?userId=2&action=update').set(ADMIN).expect(200);
        expect(res.body.data).toHaveLength(2);
        const one = await request(app.getHttpServer()).get(`/api/v1/audit-logs/${res.body.data[0].id}`).set(ADMIN).expect(200);
        expect(one.body.action).toBe('update');
        await request(app.getHttpServer()).get('/api/v1/audit-logs/999').set(ADMIN).expect(404);
      });

      it('400 for invalid filters', async () => {
        const res = await request(app.getHttpServer())
          .get('/api/v1/audit-logs?action=rename&entityId=0&from=yesterday&entityType=DROP%20TABLE')
          .set(ADMIN)
          .expect(400);
        expect(res.body.details.map((d: { field: string }) => d.field).sort()).toEqual(['action', 'entityId', 'entityType', 'from']);
        const range = await request(app.getHttpServer()).get('/api/v1/audit-logs?from=2026-10-02T00:00:00Z&to=2026-10-01T00:00:00Z').set(ADMIN).expect(400);
        expect(range.body.details[0].field).toBe('from');
      });
    });
  });
});
