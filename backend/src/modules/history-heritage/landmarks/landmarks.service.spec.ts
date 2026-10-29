import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../../common';
import type { AuditLogService } from '../../audit-log';
import type { VerificationService } from '../../sources-provenance';
import type { Landmark } from '../entities/landmark.entity';
import type { SourceReference } from '../support/source-reference';
import type { VillageLookup } from '../support/village-lookup';
import type { ListLandmarksQueryDto } from './dto/list-landmarks-query.dto';
import type { LandmarksRepository } from './landmarks.repository';
import { LandmarksService } from './landmarks.service';

function landmark(fields: Partial<Landmark> = {}): Landmark {
  return {
    id: 4,
    village_id: 4,
    name_ar: 'برك سليمان',
    name_eng: "Solomon's Pools",
    type: 'archaeological_site',
    description_ar: null,
    description_eng: null,
    images: '/uploads/landmarks/solomons-pools.jpg',
    source_id: 8,
    created_at: new Date('2026-10-20T10:00:00Z'),
    updated_at: new Date('2026-10-20T10:00:00Z'),
    ...fields,
  } as Landmark;
}

describe('LandmarksService', () => {
  let repo: jest.Mocked<LandmarksRepository>;
  let villages: jest.Mocked<VillageLookup>;
  let sources: jest.Mocked<SourceReference>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: LandmarksService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => landmark({ id })),
      findPage: jest.fn(async () => [[landmark()], 1]),
      findDuplicate: jest.fn(async () => null),
      create: jest.fn((fields: Partial<Landmark>) => ({ ...fields }) as Landmark),
      save: jest.fn(async (l: Landmark) => ({ ...l, id: l.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<LandmarksRepository>;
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
    service = new LandmarksService(dataSource, repo, villages, sources, verification, audit);
  });

  describe('listForVillage', () => {
    it('sorts by type then name by default and exposes the image as imageUrl', async () => {
      const page = await service.listForVillage(4, { page: 1, limit: 20 } as ListLandmarksQueryDto);
      expect(repo.findPage).toHaveBeenCalledWith(4, expect.any(Object), expect.any(Object), [
        { field: 'type', direction: 'ASC' },
        { field: 'nameAr', direction: 'ASC' },
      ]);
      expect(page.data[0]).toMatchObject({
        nameAr: 'برك سليمان',
        imageUrl: '/uploads/landmarks/solomons-pools.jpg',
      });
    });

    it('is 404 when the village does not exist', async () => {
      villages.exists.mockResolvedValue(false);
      await expect(
        service.listForVillage(99, { page: 1, limit: 20 } as ListLandmarksQueryDto),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('create', () => {
    it('saves a normalized landmark, queues it for review and audits it', async () => {
      await service.create(4, {
        nameAr: '  دير   الحبيبة ',
        type: 'Religious_Site',
        imageUrl: ' /uploads/landmarks/artas.jpg ',
        sourceId: 8,
      });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          village_id: 4,
          name_ar: 'دير الحبيبة',
          type: 'religious_site',
          images: '/uploads/landmarks/artas.jpg',
          source_id: 8,
        }),
        manager,
      );
      expect(verification.request).toHaveBeenCalledWith('landmark', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'landmark', action: 'create' }),
        manager,
      );
    });

    it('accepts a landmark without an image or a source', async () => {
      await service.create(4, { nameAr: 'المدرجات الزراعية' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ images: null, source_id: null, type: null }),
        manager,
      );
    });

    it('is 400 on sourceId when the source does not exist', async () => {
      sources.assertExists.mockRejectedValue(new ValidationFailedError([{ field: 'sourceId', messages: ['x'] }]));
      await expect(service.create(4, { nameAr: 'x', sourceId: 999 })).rejects.toBeInstanceOf(
        ValidationFailedError,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 409 when the village already lists the landmark', async () => {
      repo.findDuplicate.mockResolvedValue(landmark({ id: 3 }));
      await expect(service.create(4, { nameAr: 'برك سليمان' })).rejects.toMatchObject({
        code: 'LANDMARK_DUPLICATE',
      });
    });

    it('rejects a duplicate with a ConflictError and saves nothing', async () => {
      repo.findDuplicate.mockResolvedValue(landmark({ id: 3 }));
      await expect(service.create(4, { nameAr: 'برك سليمان' })).rejects.toBeInstanceOf(ConflictError);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes only the sent fields and sends the landmark back to review', async () => {
      await service.update(4, { descriptionEng: 'Three ancient reservoirs.' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ name_ar: 'برك سليمان', description_eng: 'Three ancient reservoirs.' }),
        manager,
      );
      expect(verification.markChanged).toHaveBeenCalledWith('landmark', 4, manager);
    });

    it('clears the image with null', async () => {
      await service.update(4, { imageUrl: null });
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ images: null }), manager);
    });

    it('excludes the landmark itself when checking for duplicates', async () => {
      await service.update(4, { nameAr: 'برك سليمان' });
      expect(repo.findDuplicate).toHaveBeenCalledWith(expect.objectContaining({ name_ar: 'برك سليمان' }), 4);
    });
  });

  describe('remove', () => {
    it('is 404 for an unknown landmark', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('deletes the landmark and its review entry together', async () => {
      await service.remove(4);
      expect(verification.remove).toHaveBeenCalledWith('landmark', 4, manager);
      expect(repo.delete).toHaveBeenCalledWith(4, manager);
    });
  });
});
