import 'reflect-metadata';
import { NotFoundError, ValidationFailedError } from '../../common';
import { RequestContext } from '../../core/context/request-context';
import { AuditLogService } from './audit-log.service';
import type { AuditLogsRepository } from './audit-logs.repository';
import type { AuditLog } from './entities/audit-log.entity';

describe('AuditLogService', () => {
  let repo: jest.Mocked<AuditLogsRepository>;
  let service: AuditLogService;
  const manager = { tx: true } as never;

  beforeEach(() => {
    repo = {
      insert: jest.fn(async (fields: Partial<AuditLog>) => ({ id: 1, created_at: new Date(), ...fields }) as AuditLog),
      findById: jest.fn(),
      findPage: jest.fn(async () => [[], 0] as [AuditLog[], number]),
    } as unknown as jest.Mocked<AuditLogsRepository>;
    service = new AuditLogService(repo);
  });

  describe('record', () => {
    it('stores the whole new record on create, inside the given transaction', async () => {
      await service.record({ entityType: 'source', entityId: 5, action: 'create', after: { id: 5, title: 'Census' }, userId: 2 }, manager);
      expect(repo.insert).toHaveBeenCalledWith(
        { users_id: 2, entity_type: 'source', entity_id: 5, action: 'create', old_value: null, new_value: { id: 5, title: 'Census' } },
        manager,
      );
    });

    it('stores the whole old record on delete', async () => {
      await service.record({ entityType: 'source', entityId: 5, action: 'delete', before: { id: 5, title: 'Census' }, userId: 1 });
      expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ old_value: { id: 5, title: 'Census' }, new_value: null }), undefined);
    });

    it('stores only the changed fields on update', async () => {
      await service.record({ entityType: 'source', entityId: 5, action: 'update', before: { id: 5, title: 'A', url: null }, after: { id: 5, title: 'B', url: null } });
      expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ old_value: { title: 'A' }, new_value: { title: 'B' } }), undefined);
    });

    it('writes nothing when an update changed nothing', async () => {
      await expect(service.record({ entityType: 'source', entityId: 5, action: 'update', before: { title: 'A' }, after: { title: 'A' } })).resolves.toBeNull();
      expect(repo.insert).not.toHaveBeenCalled();
    });

    it('takes the user from the current request when none is given', async () => {
      await RequestContext.run({ requestId: 'r1', userId: 7 }, () =>
        service.record({ entityType: 'source', entityId: 5, action: 'create', after: { id: 5 } }),
      );
      expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ users_id: 7 }), undefined);
    });

    it('stores no user outside a signed-in request', async () => {
      await service.record({ entityType: 'source', entityId: 5, action: 'create', after: { id: 5 } });
      expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ users_id: null }), undefined);
    });
  });

  describe('list', () => {
    it('filters, sorts newest first by default and paginates', async () => {
      const res = await service.list({ page: 2, limit: 10, entityType: 'source', entityId: 5, from: '2026-10-01T00:00:00Z' });
      expect(repo.findPage).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'source', entityId: 5, from: new Date('2026-10-01T00:00:00Z') }),
        expect.objectContaining({ page: 2, limit: 10 }),
        [{ field: 'createdAt', direction: 'DESC' }],
      );
      expect(res.meta).toMatchObject({ page: 2, limit: 10, totalItems: 0 });
    });

    it('rejects a time range that ends before it starts', async () => {
      await expect(service.list({ page: 1, limit: 20, from: '2026-10-02T00:00:00Z', to: '2026-10-01T00:00:00Z' })).rejects.toBeInstanceOf(
        ValidationFailedError,
      );
    });
  });

  it('returns an entry in the API shape', async () => {
    repo.findById.mockResolvedValue({
      id: 9,
      users_id: 3,
      entity_type: 'source',
      entity_id: 5,
      action: 'update',
      old_value: { title: 'A' },
      new_value: '{"title":"B","url":"https://x"}' as never,
      created_at: new Date('2026-10-01T08:00:00Z'),
    });
    await expect(service.get(9)).resolves.toEqual({
      id: 9,
      entityType: 'source',
      entityId: 5,
      action: 'update',
      userId: 3,
      changedFields: ['title', 'url'],
      oldValue: { title: 'A' },
      newValue: { title: 'B', url: 'https://x' },
      createdAt: '2026-10-01T08:00:00.000Z',
    });
  });

  it('returns 404 for an unknown entry', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.get(99)).rejects.toBeInstanceOf(NotFoundError);
  });
});
