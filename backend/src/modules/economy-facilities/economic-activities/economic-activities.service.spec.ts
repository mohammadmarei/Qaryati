import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError } from '../../../common';
import type { AuditLogService } from '../../audit-log';
import type { VerificationService } from '../../sources-provenance';
import type { EconomicActivity } from '../entities/economic-activity.entity';
import type { SourceReference } from '../support/source-reference';
import type { VillageLookup } from '../support/village-lookup';
import type { EconomicActivitiesRepository } from './economic-activities.repository';
import { EconomicActivitiesService } from './economic-activities.service';

function activity(fields: Partial<EconomicActivity> = {}): EconomicActivity {
  return {
    id: 7,
    village_id: 12,
    name_ar: 'زراعة الزيتون وإنتاج الزيت',
    name_eng: 'Olive farming and olive oil production',
    source_id: 3,
    created_at: new Date('2026-10-20T10:00:00Z'),
    ...fields,
  } as EconomicActivity;
}

describe('EconomicActivitiesService', () => {
  let repo: jest.Mocked<EconomicActivitiesRepository>;
  let villages: jest.Mocked<VillageLookup>;
  let sources: jest.Mocked<SourceReference>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: EconomicActivitiesService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => activity({ id })),
      findPage: jest.fn(),
      findDuplicate: jest.fn(async () => null),
      create: jest.fn((fields: Partial<EconomicActivity>) => ({ ...fields }) as EconomicActivity),
      save: jest.fn(async (a: EconomicActivity) => ({ ...a, id: a.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<EconomicActivitiesRepository>;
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
    service = new EconomicActivitiesService(dataSource, repo, villages, sources, verification, audit);
  });

  describe('create', () => {
    it('saves a normalized activity, queues it for review and audits it', async () => {
      await service.create(12, { nameAr: '  الورش   الحرفية ', nameEng: '  ', sourceId: 5 });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          village_id: 12,
          name_ar: 'الورش الحرفية',
          name_eng: null,
          source_id: 5,
        }),
        manager,
      );
      expect(verification.request).toHaveBeenCalledWith('economic-activity', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'economic-activity', action: 'create' }),
        manager,
      );
    });

    it('accepts an activity without a source', async () => {
      await service.create(12, { nameAr: 'تربية المواشي' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ source_id: null }),
        manager,
      );
      expect(sources.assertExists).not.toHaveBeenCalled();
    });

    it('is 404 when the village does not exist', async () => {
      villages.exists.mockResolvedValue(false);
      await expect(service.create(99, { nameAr: 'x' })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('is 409 when the village already lists the activity', async () => {
      repo.findDuplicate.mockResolvedValue(activity({ id: 3 }));
      await expect(service.create(12, { nameAr: 'زراعة الزيتون' })).rejects.toMatchObject({
        code: 'ECONOMIC_ACTIVITY_DUPLICATE',
      });
      await expect(service.create(99, { nameAr: 'x' })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('is 409 when the village already lists the activity', async () => {
      repo.findDuplicate.mockResolvedValue(activity({ id: 3 }));
      await expect(service.create(12, { nameAr: 'زراعة الزيتون' })).rejects.toBeInstanceOf(ConflictError);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes only the sent fields and sends the activity back to review', async () => {
      await service.update(7, { nameEng: 'Olive farming' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ name_ar: 'زراعة الزيتون وإنتاج الزيت', name_eng: 'Olive farming' }),
        manager,
      );
      expect(verification.markChanged).toHaveBeenCalledWith('economic-activity', 7, manager);
    });

    it('excludes the activity itself when checking for duplicates', async () => {
      await service.update(7, { nameAr: 'زراعة الزيتون' });
      expect(repo.findDuplicate).toHaveBeenCalledWith(12, 'زراعة الزيتون', 7);
    });

    it('clears the source with null', async () => {
      await service.update(7, { sourceId: null });
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ source_id: null }), manager);
    });
  });

  describe('remove', () => {
    it('is 404 for an unknown activity', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('deletes the activity and its review entry together', async () => {
      await service.remove(7);
      expect(verification.remove).toHaveBeenCalledWith('economic-activity', 7, manager);
      expect(repo.delete).toHaveBeenCalledWith(7, manager);
    });
  });
});
