import type { INestApplication, ModuleMetadata, Provider, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { configureApp } from '../../src/core/configure-app';
import { CoreModule } from '../../src/core/core.module';
import { AuditLogService } from '../../src/modules/audit-log/audit-log.service';
import { AuditLogsRepository } from '../../src/modules/audit-log/audit-logs.repository';
import { PermissionsGuard } from '../../src/modules/sources-provenance/permissions/permissions.guard';
import { VerificationService } from '../../src/modules/sources-provenance/verification/verification.service';
import { VerificationsRepository } from '../../src/modules/sources-provenance/verification/verifications.repository';
import { FakeDatabaseModule } from './fake-database';
import { fakeAuth } from './fake-auth';
import { FakeAuditLogsRepository, FakeVerificationsRepository } from './fake-repositories';

export interface TestAppOptions {
  controllers: Type<unknown>[];
  /** The module's own service + `{ provide: SomeRepository, useValue: fake }` entries. */
  providers: Provider[];
  imports?: ModuleMetadata['imports'];
}

/**
 * A Nest app wired like production (same prefix, error format, validation, request ids) but with
 * no MySQL and no tokens:
 *  - CoreModule + configureApp, exactly as main.ts,
 *  - audit log, verification and the permission guard on in-memory fakes,
 *  - `x-test-user` header instead of JWT (see fake-auth.ts).
 *
 * Usage:
 *   let api: TestApp;
 *   beforeAll(async () => { api = await createTestApp({ controllers: [...], providers: [...] }); });
 *   afterAll(() => api.close());
 *   await api.http().get('/api/v1/villages').expect(200);
 */
export async function createTestApp(options: TestAppOptions) {
  const audit = new FakeAuditLogsRepository();
  const verifications = new FakeVerificationsRepository();

  const moduleRef = await Test.createTestingModule({
    imports: [FakeDatabaseModule, CoreModule, ...(options.imports ?? [])],
    controllers: options.controllers,
    providers: [
      AuditLogService,
      VerificationService,
      PermissionsGuard,
      { provide: AuditLogsRepository, useValue: audit },
      { provide: VerificationsRepository, useValue: verifications },
      ...options.providers,
    ],
  }).compile();

  const app: INestApplication<App> = moduleRef.createNestApplication({ logger: false });
  app.use(fakeAuth);
  configureApp(app);
  await app.init();

  return {
    app,
    audit,
    verifications,
    http: () => request(app.getHttpServer()),
    close: () => app.close(),
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;