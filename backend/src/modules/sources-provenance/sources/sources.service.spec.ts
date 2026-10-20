import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import type { AuditLogService } from '../../audit-log';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../../common';
import type { Source } from '../entities/source.entity';
import type { VerificationService } from '../verification/verification.service';
import { SourcesService } from './sources.service';
import type { SourcesRepository } from './sources.repository';

function source(fields: Partial<Source> = {}): Source {
  return {
    id: 1,
    title: 'Village Statistics, 1945',
    author: null,
    organization: 'Government of Palestine',
    url: null,
    source_type: 'census',
    publication_date: '1945-01-01',
    accessed_at: null,
    notes_ar: null,
    notes_eng: null,
    created_at: new Date('2026-10-17T10:00:00Z'),
    related_villages: null,
    reference: null,
    ...fields,
  } as Source;
}

const noUsage = {
  'village-name': 0,
  'village-relation': 0,
  'population-record': 0,
  'historical-event': 0,
  landmark: 0,
  'agricultural-product': 0,
  'economic-activity': 0,
  facility: 0,
};

describe('SourcesService', () => {
  let repo: jest.Mocked<SourcesRepository>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: SourcesService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => source({ id })),
      findPage: jest.fn(),
      findDuplicate: jest.fn(async () => null),
      countReferences: jest.fn(async () => ({ ...noUsage })),
      create: jest.fn(() => ({}) as Source),
      save: jest.fn(async (s: Source) => ({ ...s, id: s.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<SourcesRepository>;
    verification = {
      request: jest.fn(),
      markChanged: jest.fn(),
      remove: jest.fn(),
      summaryFor: jest.fn(async () => ({ status: 'pending', verifiedAt: null })),
      summariesFor: jest.fn(async () => new Map()),
    } as unknown as jest.Mocked<VerificationService>;
    const dataSource = { transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)) } as unknown as DataSource;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    service = new SourcesService(dataSource, repo, verification, audit);
  });

  describe('create', () => {
    const dto = { title: '  Census of Palestine 1931 ', type: 'census' as const, author: 'E. Mills', publicationDate: '1932-01-01' };

    it('saves the source and queues it for review in the same transaction', async () => {
      await service.create(dto);
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ title: 'Census of Palestine 1931', source_type: 'census', author: 'E. Mills' }), manager);
      expect(verification.request).toHaveBeenCalledWith('source', 42, manager);
    });

    it('records the new source in the audit log in the same transaction', async () => {
      await service.create(dto);
      expect(audit.record).toHaveBeenCalledWith(
        { entityType: 'source', entityId: 42, action: 'create', after: expect.objectContaining({ title: 'Census of Palestine 1931' }) },
        manager,
      );
    });

    it('writes no audit entry when the source is rejected', async () => {
      repo.findDuplicate.mockResolvedValue(source({ id: 7 }));
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictError);
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('requires an author or an organization', async () => {
      await expect(service.create({ title: 'Untitled notes', type: 'archive' })).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects a duplicate of an existing source', async () => {
      repo.findDuplicate.mockResolvedValue(source({ id: 7 }));
      await expect(service.create(dto)).rejects.toMatchObject({ code: 'SOURCE_DUPLICATE', statusCode: 409 });
    });

    it('converts accessedAt to a date', async () => {
      await service.create({ ...dto, type: 'website', url: 'https://example.org', accessedAt: '2026-10-01T09:30:00Z' });
      const saved = repo.save.mock.calls[0][0];
      expect(saved.accessed_at).toEqual(new Date('2026-10-01T09:30:00Z'));
    });
  });

  describe('update', () => {
    it('changes only the fields sent and sends the source back to review', async () => {
      await service.update(1, { reference: 'Jerusalem, 1945, p. 23' });
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ reference: 'Jerusalem, 1945, p. 23', organization: 'Government of Palestine' }), manager);
      expect(verification.markChanged).toHaveBeenCalledWith('source', 1, manager);
    });

    it('gives the audit log the source before and after the change', async () => {
      await service.update(1, { reference: 'Jerusalem, 1945, p. 23' });
      const [change, tx] = audit.record.mock.calls[0];
      expect(tx).toBe(manager);
      expect(change).toMatchObject({ entityType: 'source', entityId: 1, action: 'update' });
      expect(change.before).toMatchObject({ reference: null });
      expect(change.after).toMatchObject({ reference: 'Jerusalem, 1945, p. 23' });
    });

    it('does not allow removing both author and organization', async () => {
      await expect(service.update(1, { organization: null })).rejects.toBeInstanceOf(ValidationFailedError);
    });

    it('ignores the source itself when checking for duplicates', async () => {
      await service.update(1, { title: 'Village Statistics, 1945' });
      expect(repo.findDuplicate).toHaveBeenCalledWith(expect.anything(), 1);
    });

    it('returns 404 for an unknown source', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.update(9, { title: 'New title' })).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('remove', () => {
    it('deletes an unused source together with its verification record', async () => {
      await service.remove(1);
      expect(verification.remove).toHaveBeenCalledWith('source', 1, manager);
      expect(repo.delete).toHaveBeenCalledWith(1, manager);
      expect(audit.record).toHaveBeenCalledWith(
        { entityType: 'source', entityId: 1, action: 'delete', before: expect.objectContaining({ title: 'Village Statistics, 1945' }) },
        manager,
      );
    });

    it('refuses to delete a source that is still cited, and says where', async () => {
      repo.countReferences.mockResolvedValue({ ...noUsage, 'population-record': 3, landmark: 1 });
      const error = await service.remove(1).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictError);
      expect(error).toMatchObject({ code: 'SOURCE_IN_USE' });
      expect((error as ConflictError).details).toEqual([
        { field: 'population-record', messages: ['3 record(s) cite this source'] },
        { field: 'landmark', messages: ['1 record(s) cite this source'] },
      ]);
      expect(repo.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  it('reports usage per kind of data with a total', async () => {
    repo.countReferences.mockResolvedValue({ ...noUsage, facility: 2 });
    await expect(service.usage(1)).resolves.toMatchObject({ sourceId: 1, total: 2, usedBy: { facility: 2 } });
  });

  it('lists sources with their review status', async () => {
    repo.findPage.mockResolvedValue([[source({ id: 1 }), source({ id: 2 })], 2]);
    verification.summariesFor.mockResolvedValue(new Map([[1, { status: 'verified', verifiedAt: '2026-10-01T00:00:00.000Z' }]]));
    const page = await service.list({ page: 1, limit: 20 });
    expect(page.meta).toEqual({ page: 1, limit: 20, totalItems: 2, totalPages: 1 });
    expect(page.data.map((s) => s.verification?.status ?? null)).toEqual(['verified', null]);
  });

  it('rejects sort fields that are not whitelisted', async () => {
    await expect(service.list({ page: 1, limit: 20, sort: 'password' })).rejects.toBeInstanceOf(ValidationFailedError);
  });
});
