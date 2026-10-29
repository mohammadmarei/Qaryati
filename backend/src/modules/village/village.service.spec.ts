import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { BusinessRuleError, ConflictError, ValidationFailedError } from '../../common';
import type { AuditLogService } from '../audit-log';
import type { VerificationService } from '../sources-provenance';
import type { Village } from './entities/village.entity';
import type { VillageSearchIndex } from './search/village-search-index';
import type { VillageRepository } from './village.repository';
import { VillageService } from './village.service';

function village(fields: Partial<Village> = {}): Village {
  return {
    id: 3,
    current_name: 'بتير',
    english_name: 'Battir',
    latitude: '31.724000',
    longitude: '35.126000',
    governorate_id: 2,
    record_status: 'draft',
    elevation_meters: null,
    land_area_dunums: null,
    ...fields,
  } as Village;
}

describe('VillageService (writing)', () => {
  let repo: jest.Mocked<VillageRepository>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let searchIndex: jest.Mocked<VillageSearchIndex>;
  let service: VillageService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => village({ id })),
      findGovernorate: jest.fn(async () => null),
      findNames: jest.fn(async () => []),
      governorateExists: jest.fn(async () => true),
      findDuplicate: jest.fn(async () => null),
      countContent: jest.fn(async () => ({})),
      create: jest.fn((fields: Partial<Village>) => ({ ...fields }) as Village),
      save: jest.fn(async (v: Village) => ({ ...v, id: v.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<VillageRepository>;
    verification = { request: jest.fn(), markChanged: jest.fn(), remove: jest.fn() } as unknown as jest.Mocked<VerificationService>;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    searchIndex = { refresh: jest.fn() } as unknown as jest.Mocked<VillageSearchIndex>;
    const dataSource = {
      transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)),
    } as unknown as DataSource;
    service = new VillageService(repo, dataSource, verification, audit, searchIndex);
  });

  describe('create', () => {
    it('saves a draft, queues it for review, audits it, and refreshes the search text after the commit', async () => {
      await service.create({ currentName: '  بيت   لحم ', governorateId: 2, latitude: 31.7, longitude: 35.2 });

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          current_name: 'بيت لحم',
          record_status: 'draft',
          latitude: '31.700000',
          longitude: '35.200000',
          elevation_meters: null,
        }),
      );
      expect(repo.save).toHaveBeenCalledWith(expect.any(Object), manager);
      expect(verification.request).toHaveBeenCalledWith('village', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ entityType: 'village', action: 'create' }), manager);
      expect(searchIndex.refresh).toHaveBeenCalledWith(42);
    });

    it('accepts a village with only a name: incomplete data is allowed in a draft', async () => {
      await expect(service.create({ currentName: 'خربة' })).resolves.toBeDefined();
    });

    it('is 400 when the governorate does not exist', async () => {
      repo.governorateExists.mockResolvedValue(false);
      await expect(service.create({ currentName: 'x', governorateId: 99 })).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 400 when only one coordinate is given', async () => {
      await expect(service.create({ currentName: 'x', latitude: 31.7 })).rejects.toBeInstanceOf(ValidationFailedError);
    });

    it('is 409 for the same name in the same governorate', async () => {
      repo.findDuplicate.mockResolvedValue(village({ id: 9 }));
      await expect(service.create({ currentName: 'بتير', governorateId: 2 })).rejects.toMatchObject({
        code: 'VILLAGE_DUPLICATE',
      });
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('is 404 for an unknown village', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.update(99, { englishName: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('changes only what was sent, sends the village back to review and audits the old and new value', async () => {
      await service.update(3, { elevationMeters: 250.5 });

      const saved = repo.save.mock.calls[0][0];
      expect(saved).toMatchObject({ current_name: 'بتير', elevation_meters: '250.50' });
      expect(verification.markChanged).toHaveBeenCalledWith('village', 3, manager);
      const change = audit.record.mock.calls[0][0];
      expect(change).toMatchObject({ entityType: 'village', entityId: 3, action: 'update' });
      expect(change.before).toMatchObject({ elevation_meters: null });
      expect(change.after).toMatchObject({ elevation_meters: '250.50' });
      expect(searchIndex.refresh).not.toHaveBeenCalled();
    });

    it('refreshes the search text when a name changes', async () => {
      await service.update(3, { currentName: 'بِتّير' });
      expect(searchIndex.refresh).toHaveBeenCalledWith(3);
    });

    it('clears an optional field with null, and clears coordinates together', async () => {
      await service.update(3, { elevationMeters: null, latitude: null, longitude: null });
      expect(repo.save.mock.calls[0][0]).toMatchObject({ elevation_meters: null, latitude: null, longitude: null });
    });

    it('is 400 when only one coordinate is cleared', async () => {
      await expect(service.update(3, { latitude: null })).rejects.toBeInstanceOf(ValidationFailedError);
    });

    describe('publishing (ADR-0008, decision 9)', () => {
      it('publishes a complete village', async () => {
        await service.update(3, { recordStatus: 'published' });
        expect(repo.save.mock.calls[0][0]).toMatchObject({ record_status: 'published' });
      });

      it('is 422 with the missing fields when the minimum is not met, and writes nothing', async () => {
        repo.findById.mockResolvedValue(village({ governorate_id: null, latitude: null, longitude: null }));
        const error = await service.update(3, { recordStatus: 'published' }).catch((e) => e);
        expect(error).toBeInstanceOf(BusinessRuleError);
        expect(error).toMatchObject({ statusCode: 422, code: 'VILLAGE_INCOMPLETE' });
        expect(error.details?.map((d: { field: string }) => d.field)).toEqual(['governorate', 'coordinates']);
        expect(repo.save).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
      });

      it('publishes together with the missing data in one request', async () => {
        repo.findById.mockResolvedValue(village({ governorate_id: null }));
        await service.update(3, { recordStatus: 'published', governorateId: 2 });
        expect(repo.save.mock.calls[0][0]).toMatchObject({ governorate_id: 2, record_status: 'published' });
      });

      it('does not let a published village lose its minimum', async () => {
        repo.findById.mockResolvedValue(village({ record_status: 'published' }));
        await expect(service.update(3, { governorateId: null })).rejects.toBeInstanceOf(BusinessRuleError);
        await expect(service.update(3, { latitude: null, longitude: null })).rejects.toBeInstanceOf(BusinessRuleError);
      });

      it('lets a draft lose data, and unpublishing never needs the minimum', async () => {
        await expect(service.update(3, { governorateId: null })).resolves.toBeDefined();
        repo.findById.mockResolvedValue(village({ record_status: 'published', latitude: null, longitude: null }));
        await expect(service.update(3, { recordStatus: 'draft' })).resolves.toBeDefined();
      });
    });

    it('is 409 when the change makes it a duplicate of another village, ignoring itself', async () => {
      repo.findDuplicate.mockResolvedValue(village({ id: 9 }));
      await expect(service.update(3, { currentName: 'جفنا' })).rejects.toBeInstanceOf(ConflictError);
      expect(repo.findDuplicate).toHaveBeenCalledWith(expect.any(Object), 3);
    });
  });

  describe('remove', () => {
    it('deletes an empty village with its review entry and audits the old record, in one transaction', async () => {
      await service.remove(3);
      expect(verification.remove).toHaveBeenCalledWith('village', 3, manager);
      expect(repo.delete).toHaveBeenCalledWith(3, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'village', entityId: 3, action: 'delete', before: expect.objectContaining({ id: 3 }) }),
        manager,
      );
    });

    it('is 409 while the village still has content, and deletes nothing', async () => {
      repo.countContent.mockResolvedValue({ population: 3, landmarks: 1 });
      const error = await service.remove(3).catch((e) => e);
      expect(error).toBeInstanceOf(ConflictError);
      expect(error).toMatchObject({ statusCode: 409, code: 'VILLAGE_HAS_CONTENT' });
      expect(error.details).toEqual([
        { field: 'population', messages: ['3 record(s)'] },
        { field: 'landmarks', messages: ['1 record(s)'] },
      ]);
      expect(repo.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('is 404 for an unknown village', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
