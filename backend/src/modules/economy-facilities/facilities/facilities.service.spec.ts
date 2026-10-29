import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../../common';
import type { AuditLogService } from '../../audit-log';
import type { VerificationService } from '../../sources-provenance';
import type { Facility } from '../entities/facility.entity';
import type { SourceReference } from '../support/source-reference';
import type { VillageLookup } from '../support/village-lookup';
import type { FacilitiesRepository } from './facilities.repository';
import { FacilitiesService } from './facilities.service';

function facility(fields: Partial<Facility> = {}): Facility {
  return {
    id: 7,
    village_id: 12,
    name_ar: 'مدارس سنجل',
    name_eng: 'Sinjil schools',
    type: 'school',
    count: '4',
    source_id: 3,
    created_at: new Date('2026-10-20T10:00:00Z'),
    updated_at: new Date('2026-10-20T10:00:00Z'),
    ...fields,
  } as Facility;
}

describe('FacilitiesService', () => {
  let repo: jest.Mocked<FacilitiesRepository>;
  let villages: jest.Mocked<VillageLookup>;
  let sources: jest.Mocked<SourceReference>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: FacilitiesService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => facility({ id })),
      findPage: jest.fn(),
      findDuplicate: jest.fn(async () => null),
      findConflictingIds: jest.fn(async () => new Set<number>()),
      create: jest.fn((fields: Partial<Facility>) => ({ ...fields }) as Facility),
      save: jest.fn(async (f: Facility) => ({ ...f, id: f.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<FacilitiesRepository>;
    villages = { exists: jest.fn(async () => true) } as unknown as jest.Mocked<VillageLookup>;
    sources = { assertExists: jest.fn(async () => undefined) } as unknown as jest.Mocked<SourceReference>;
    verification = {
      request: jest.fn(),
      markChanged: jest.fn(),
      remove: jest.fn(),
      summaryFor: jest.fn(async () => ({ status: 'pending', verifiedAt: null })),
      summariesFor: jest.fn(async () => new Map()),
    } as unknown as jest.Mocked<VerificationService>;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    const dataSource = {
      transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)),
    } as unknown as DataSource;
    service = new FacilitiesService(dataSource, repo, villages, sources, verification, audit);
  });

  describe('create', () => {
    const dto = {
      nameAr: '  مدارس   سنجل ',
      nameEng: 'Sinjil schools',
      type: ' School ',
      count: 4,
      sourceId: 3,
    };

    it('saves the facility, queues it for review and audits it in the same transaction', async () => {
      await service.create(12, dto);
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          village_id: 12,
          name_ar: 'مدارس سنجل',
          type: 'school',
          count: '4',
          source_id: 3,
        }),
        manager,
      );
      expect(verification.request).toHaveBeenCalledWith('facility', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'facility', entityId: 42, action: 'create' }),
        manager,
      );
    });

    it('is 404 when the village does not exist', async () => {
      villages.exists.mockResolvedValue(false);
      await expect(service.create(99, dto)).rejects.toBeInstanceOf(NotFoundError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 400 on sourceId when the source does not exist', async () => {
      sources.assertExists.mockRejectedValue(
        new ValidationFailedError([{ field: 'sourceId', messages: ['Source 3 does not exist'] }]),
      );
      await expect(service.create(12, dto)).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('refuses a count without a source', async () => {
      await expect(
        service.create(12, { nameAr: 'مدارس', count: 4 }),
      ).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('accepts a facility with neither count nor source (stays pending)', async () => {
      await service.create(12, { nameAr: 'مكتبة القرية' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ count: null, source_id: null, type: null }),
        manager,
      );
    });

    it('is 409 when the same facility is already stored', async () => {
      repo.findDuplicate.mockResolvedValue(facility({ id: 5 }));
      await expect(service.create(12, dto)).rejects.toMatchObject({
        code: 'FACILITY_DUPLICATE',
      });
      await expect(service.create(99, dto)).rejects.toBeInstanceOf(NotFoundError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 400 on sourceId when the source does not exist', async () => {
      sources.assertExists.mockRejectedValue(
        new ValidationFailedError([{ field: 'sourceId', messages: ['Source 3 does not exist'] }]),
      );
      await expect(service.create(12, dto)).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('refuses a count without a source', async () => {
      await expect(
        service.create(12, { nameAr: 'مدارس', count: 4 }),
      ).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('accepts a facility with neither count nor source (stays pending)', async () => {
      await service.create(12, { nameAr: 'مكتبة القرية' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ count: null, source_id: null, type: null }),
        manager,
      );
    });

    it('is 409 when the same facility is already stored', async () => {
      repo.findDuplicate.mockResolvedValue(facility({ id: 5 }));
      await expect(service.create(12, dto)).rejects.toBeInstanceOf(ConflictError);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('applies only the sent fields and sends the facility back to review', async () => {
      await service.update(7, { count: 5 });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 7, count: '5', name_ar: 'مدارس سنجل' }),
        manager,
      );
      expect(verification.markChanged).toHaveBeenCalledWith('facility', 7, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'update', entityId: 7 }),
        manager,
      );
    });

    it('cannot keep a count after the source is cleared', async () => {
      await expect(service.update(7, { sourceId: null })).rejects.toBeInstanceOf(
        ValidationFailedError,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('clears the count with null', async () => {
      await service.update(7, { count: null });
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ count: null }), manager);
    });

    it('is 404 for an unknown facility', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.update(99, { count: 2 })).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('get', () => {
    it('flags a facility whose sources disagree on the count', async () => {
      repo.findConflictingIds.mockResolvedValue(new Set([7]));
      const result = await service.get(7);
      expect(result.conflicting).toBe(true);
      expect(result.count).toBe(4);
    });
  });

  describe('remove', () => {
    it('deletes the facility, its review entry and audits it in one transaction', async () => {
      await service.remove(7);
      expect(verification.remove).toHaveBeenCalledWith('facility', 7, manager);
      expect(repo.delete).toHaveBeenCalledWith(7, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'delete', entityId: 7 }),
        manager,
      );
    });
  });
});
