import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import type { AuditLogService } from '../../audit-log';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../../common';
import type { Verification } from '../entities/verification.entity';
import { VerificationService } from './verification.service';
import type { VerificationsRepository } from './verifications.repository';

function row(fields: Partial<Verification>): Verification {
  return { id: 1, entity_type: 'source', entity_id: 10, status: 'pending', notes: null, verified_by: null, verified_at: null, ...fields } as Verification;
}

describe('VerificationService', () => {
  let repo: jest.Mocked<VerificationsRepository>;
  let service: VerificationService;
  let audit: jest.Mocked<AuditLogService>;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(),
      findFor: jest.fn(),
      findManyFor: jest.fn(),
      findPage: jest.fn(),
      save: jest.fn(async (v: Verification) => v),
      create: jest.fn((fields: Partial<Verification>) => row({ id: 0, ...fields })),
      deleteFor: jest.fn(),
    } as unknown as jest.Mocked<VerificationsRepository>;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    const dataSource = { transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)) } as unknown as DataSource;
    service = new VerificationService(dataSource, repo, audit);
  });

  describe('request', () => {
    it('creates a pending record when none exists', async () => {
      repo.findFor.mockResolvedValue(null);
      const v = await service.request('source', 10);
      expect(repo.create).toHaveBeenCalledWith({ entity_type: 'source', entity_id: 10 }, undefined);
      expect(v.status).toBe('pending');
    });

    it('leaves an already pending record untouched', async () => {
      const pending = row({ status: 'pending' });
      repo.findFor.mockResolvedValue(pending);
      await expect(service.request('source', 10)).resolves.toBe(pending);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('markChanged', () => {
    it('sends a verified record back to pending and clears the reviewer', async () => {
      repo.findFor.mockResolvedValue(row({ status: 'verified', verified_by: 3, verified_at: new Date(), notes: 'ok' }));
      const v = await service.markChanged('source', 10);
      expect(v).toMatchObject({ status: 'pending', verified_by: null, verified_at: null, notes: null });
    });

    it('passes the caller transaction through to the repository', async () => {
      const manager = {} as never;
      repo.findFor.mockResolvedValue(row({ status: 'rejected' }));
      await service.markChanged('source', 10, manager);
      expect(repo.findFor).toHaveBeenCalledWith('source', 10, manager);
      expect(repo.save).toHaveBeenCalledWith(expect.anything(), manager);
    });
  });

  describe('decide', () => {
    const reviewer = { id: 5, roles: ['reviewer'] };

    it('records the decision, the reviewer and the time', async () => {
      repo.findById.mockResolvedValue(row({ status: 'pending' }));
      const res = await service.decide(1, { status: 'verified' }, reviewer);
      expect(res).toMatchObject({ status: 'verified', verifiedBy: 5 });
      expect(res.verifiedAt).not.toBeNull();
    });

    it('saves the decision and its audit entry in one transaction', async () => {
      repo.findById.mockResolvedValue(row({ status: 'pending' }));
      await service.decide(1, { status: 'verified' }, reviewer);
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'verified' }), manager);
      expect(audit.record).toHaveBeenCalledWith(
        {
          entityType: 'source',
          entityId: 10,
          action: 'verify',
          before: { status: 'pending', notes: null },
          after: { status: 'verified', notes: null },
          userId: 5,
        },
        manager,
      );
    });

    it('records a rejection with its reason', async () => {
      repo.findById.mockResolvedValue(row({ status: 'pending' }));
      await service.decide(1, { status: 'rejected', notes: 'Page number is wrong' }, reviewer);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'reject', after: { status: 'rejected', notes: 'Page number is wrong' } }),
        manager,
      );
    });

    it('stores the reason when rejecting', async () => {
      repo.findById.mockResolvedValue(row({ status: 'pending' }));
      const res = await service.decide(1, { status: 'rejected', notes: 'Page number is wrong' }, reviewer);
      expect(res).toMatchObject({ status: 'rejected', notes: 'Page number is wrong' });
    });

    it('refuses to decide a record that is not pending', async () => {
      repo.findById.mockResolvedValue(row({ status: 'verified' }));
      await expect(service.decide(1, { status: 'rejected', notes: 'x' }, reviewer)).rejects.toMatchObject({
        code: 'VERIFICATION_NOT_PENDING',
      });
      await expect(service.decide(1, { status: 'rejected', notes: 'x' }, reviewer)).rejects.toBeInstanceOf(BusinessRuleError);
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('applies the per-resource rule, not only the generic one', async () => {
      repo.findById.mockResolvedValue(row({ status: 'pending' }));
      await expect(service.decide(1, { status: 'verified' }, { id: 9, roles: ['editor'] })).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('returns 404 for an unknown id', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.decide(99, { status: 'verified' }, reviewer)).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  it('summarises statuses by record id', async () => {
    repo.findManyFor.mockResolvedValue([row({ entity_id: 10, status: 'verified', verified_at: new Date('2026-10-01T00:00:00Z') })]);
    const map = await service.summariesFor('source', [10, 11]);
    expect(map.get(10)).toEqual({ status: 'verified', verifiedAt: '2026-10-01T00:00:00.000Z' });
    expect(map.has(11)).toBe(false);
  });
});
