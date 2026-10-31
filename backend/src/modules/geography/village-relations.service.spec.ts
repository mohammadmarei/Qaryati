import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../common';
import type { VillageRelation } from '../../village-relations/village-relation.entity';
import type { AuditLogService } from '../audit-log';
import type { SourcesService, VerificationService } from '../sources-provenance';
import type { GeographyRepository } from './geography.repository';
import { VillageRelationsService } from './village-relations.service';

const manager = { tx: true };

function relation(fields: Partial<VillageRelation> = {}): VillageRelation {
  return {
    id: 7,
    village_id: 1,
    related_village_id: 2,
    distance_km: '12.00',
    description: null,
    source_id: 5,
    ...fields,
  } as VillageRelation;
}

const brief = (id: number, lat: string | null = '31.9', lng: string | null = '35.2') =>
  ({ id, current_name: `v${id}`, english_name: null, latitude: lat, longitude: lng }) as never;

describe('VillageRelationsService', () => {
  let repo: jest.Mocked<GeographyRepository>;
  let sources: jest.Mocked<SourcesService>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: VillageRelationsService;

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => relation({ id })),
      villageExists: jest.fn(async () => true),
      findPage: jest.fn(async () => [[relation()], 1]),
      findDistances: jest.fn(async () => [{ id: 7, village_id: 1, related_village_id: 2, distance_km: '12.00' }]),
      // about 10 km apart, so a recorded 12 km is plausible and raises no warning
      villagesById: jest.fn(async () => new Map([[1, brief(1, '31.90', '35.20')], [2, brief(2, '31.99', '35.20')]])),
      findDuplicate: jest.fn(async () => null),
      create: jest.fn((fields: Partial<VillageRelation>) => ({ ...fields }) as VillageRelation),
      save: jest.fn(async (r: VillageRelation) => ({ ...r, id: r.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<GeographyRepository>;
    sources = { assertExists: jest.fn() } as unknown as jest.Mocked<SourcesService>;
    verification = {
      request: jest.fn(),
      markChanged: jest.fn(),
      remove: jest.fn(),
      summariesFor: jest.fn(async () => new Map()),
    } as unknown as jest.Mocked<VerificationService>;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    const dataSource = { transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)) } as unknown as DataSource;
    service = new VillageRelationsService(dataSource, repo, sources, verification, audit);
  });

  describe('create', () => {
    it('saves the link, queues it for review and audits it in one transaction', async () => {
      await service.create(1, { relatedVillageId: 2, distanceKm: 12, sourceId: 5, description: ' بجانب الوادي ' });

      expect(repo.create).toHaveBeenCalledWith({
        village_id: 1,
        related_village_id: 2,
        distance_km: '12.00',
        description: 'بجانب الوادي',
        source_id: 5,
      });
      expect(repo.save).toHaveBeenCalledWith(expect.any(Object), manager);
      expect(verification.request).toHaveBeenCalledWith('village-relation', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'village-relation', action: 'create' }),
        manager,
      );
    });

    it('is 404 when the village in the URL does not exist', async () => {
      repo.villageExists.mockResolvedValue(false);
      await expect(service.create(99, { relatedVillageId: 2 })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('is 400 for a village near itself', async () => {
      const error = await service.create(1, { relatedVillageId: 1 }).catch((e) => e);
      expect(error).toBeInstanceOf(ValidationFailedError);
      expect(error.details[0].field).toBe('relatedVillageId');
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 400 when the other village does not exist', async () => {
      repo.villageExists.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      await expect(service.create(1, { relatedVillageId: 999 })).rejects.toBeInstanceOf(ValidationFailedError);
    });

    it('is 400 for a distance without a source (decision 8)', async () => {
      const error = await service.create(1, { relatedVillageId: 2, distanceKm: 12 }).catch((e) => e);
      expect(error).toBeInstanceOf(ValidationFailedError);
      expect(error.details[0].field).toBe('sourceId');
    });

    it('accepts a link without distance and source', async () => {
      await expect(service.create(1, { relatedVillageId: 2 })).resolves.toBeDefined();
    });

    it('is 400 when the source does not exist', async () => {
      sources.assertExists.mockRejectedValue(new NotFoundError('Source', 9));
      const error = await service.create(1, { relatedVillageId: 2, distanceKm: 1, sourceId: 9 }).catch((e) => e);
      expect(error).toBeInstanceOf(ValidationFailedError);
      expect(error.details[0].field).toBe('sourceId');
    });

    it('is 409 for the same pair, distance and source', async () => {
      repo.findDuplicate.mockResolvedValue(relation({ id: 3 }));
      await expect(service.create(1, { relatedVillageId: 2, distanceKm: 12, sourceId: 5 })).rejects.toMatchObject({
        code: 'RELATION_DUPLICATE',
      });
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes what was sent, goes back to review and audits the old and new value', async () => {
      await service.update(7, { distanceKm: 14.5 });
      expect(repo.save.mock.calls[0][0]).toMatchObject({ distance_km: '14.50', source_id: 5 });
      expect(verification.markChanged).toHaveBeenCalledWith('village-relation', 7, manager);
      const change = audit.record.mock.calls[0][0];
      expect(change.before).toMatchObject({ distance_km: '12.00' });
      expect(change.after).toMatchObject({ distance_km: '14.50' });
    });

    it('does not let a link keep its distance and lose its source', async () => {
      await expect(service.update(7, { sourceId: null })).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('lets a link drop the distance and the source together', async () => {
      await service.update(7, { distanceKm: null, sourceId: null });
      expect(repo.save.mock.calls[0][0]).toMatchObject({ distance_km: null, source_id: null });
    });

    it('is 404 for an unknown link, and 409 when the change makes it a duplicate', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.update(99, { description: 'x' })).rejects.toBeInstanceOf(NotFoundError);
      repo.findById.mockResolvedValue(relation());
      repo.findDuplicate.mockResolvedValue(relation({ id: 8 }));
      await expect(service.update(7, { distanceKm: 20 })).rejects.toBeInstanceOf(ConflictError);
      expect(repo.findDuplicate).toHaveBeenCalledWith(expect.any(Object), 7);
    });
  });

  describe('remove', () => {
    it('deletes the link with its review entry and audits the old record, in one transaction', async () => {
      await service.remove(7);
      expect(verification.remove).toHaveBeenCalledWith('village-relation', 7, manager);
      expect(repo.delete).toHaveBeenCalledWith(7, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'delete', before: expect.objectContaining({ id: 7 }) }),
        manager,
      );
    });
  });

  describe('reading', () => {
    it('shows the village at the other end, from either side', async () => {
      const fromFirst = await service.listForVillage(1, { page: 1, limit: 20 });
      expect(fromFirst.data[0].nearbyVillage?.id).toBe(2);
      const fromSecond = await service.listForVillage(2, { page: 1, limit: 20 });
      expect(fromSecond.data[0].nearbyVillage?.id).toBe(1);
      expect(fromFirst.data[0]).toMatchObject({ distanceKm: 12, conflicting: false, warnings: [] });
    });

    it('flags both links when the sources disagree by more than 10 %, across pages', async () => {
      const rows = [relation({ id: 7, distance_km: '12.00' }), relation({ id: 8, village_id: 2, related_village_id: 1, distance_km: '18.00' })];
      repo.findPage.mockResolvedValue([[rows[0]], 2]);
      repo.findDistances.mockResolvedValue(rows.map((r) => ({ ...r })));
      const result = await service.listForVillage(1, { page: 1, limit: 1 });
      expect(result.data[0].conflicting).toBe(true);
    });

    it('un-flags the conflict once a reviewer rejects the other value', async () => {
      const rows = [relation({ id: 7, distance_km: '12.00' }), relation({ id: 8, village_id: 2, related_village_id: 1, distance_km: '18.00' })];
      repo.findPage.mockResolvedValue([[rows[0]], 2]);
      repo.findDistances.mockResolvedValue(rows.map((r) => ({ ...r })));
      verification.summariesFor.mockResolvedValue(new Map([[8, { status: 'rejected', verifiedAt: null }]]) as never);
      const result = await service.listForVillage(1, { page: 1, limit: 1 });
      expect(result.data[0].conflicting).toBe(false);
    });

    it('flags a suspicious distance but still returns it', async () => {
      repo.findPage.mockResolvedValue([[relation({ distance_km: '0.10' })], 1]);
      repo.villagesById.mockResolvedValue(new Map([[1, brief(1, '31.9', '35.2')], [2, brief(2, '32.9', '35.2')]]));
      const result = await service.listForVillage(1, { page: 1, limit: 20 });
      expect(result.data[0].warnings).toEqual(['distance-shorter-than-straight-line']);
    });

    it('is 404 for an unknown village', async () => {
      repo.villageExists.mockResolvedValue(false);
      await expect(service.listForVillage(99, { page: 1, limit: 20 })).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
