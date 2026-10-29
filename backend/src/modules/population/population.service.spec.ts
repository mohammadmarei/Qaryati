import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import type { AuditLogService } from '../audit-log';
import {
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../common';
import type {
  SourcesService,
  VerificationService,
} from '../sources-provenance';
import type { PopulationRecord } from './entities/population-record.entity';
import type { PopulationRepository } from './population.repository';
import { PopulationService } from './population.service';

function record(fields: Partial<PopulationRecord> = {}): PopulationRecord {
  return {
    id: 7,
    village_id: 12,
    reference_year: 1945,
    population: 640,
    notes: null,
    type_of_figure: 'census',
    source_id: 3,
    created_at: new Date('2026-10-17T10:00:00Z'),
    updated_at: new Date('2026-10-17T10:00:00Z'),
    ...fields,
  } as PopulationRecord;
}

describe('PopulationService', () => {
  let repo: jest.Mocked<PopulationRepository>;
  let sources: jest.Mocked<SourcesService>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: PopulationService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => record({ id })),
      villageExists: jest.fn(async () => true),
      findPage: jest.fn(),
      findDuplicate: jest.fn(async () => null),
      findConflictKeys: jest.fn(async () => new Set<string>()),
      create: jest.fn(
        (fields: Partial<PopulationRecord>) =>
          ({ ...fields }) as PopulationRecord,
      ),
      save: jest.fn(async (r: PopulationRecord) => ({ ...r, id: r.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<PopulationRepository>;
    sources = {
      assertExists: jest.fn(async () => undefined),
    } as unknown as jest.Mocked<SourcesService>;
    verification = {
      request: jest.fn(),
      markChanged: jest.fn(),
      remove: jest.fn(),
      summaryFor: jest.fn(async () => ({
        status: 'pending',
        verifiedAt: null,
      })),
      summariesFor: jest.fn(async () => new Map()),
    } as unknown as jest.Mocked<VerificationService>;
    const dataSource = {
      transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)),
    } as unknown as DataSource;
    audit = { record: jest.fn() } as unknown as jest.Mocked<AuditLogService>;
    service = new PopulationService(dataSource, repo, sources, verification, audit);
  });

  describe('create', () => {
    const dto = {
      referenceYear: 1945,
      population: 640,
      sourceId: 3,
      typeOfFigure: ' Census ',
      notes: '  village statistics ',
    };

    it('saves the record and queues it for review in the same transaction', async () => {
      await service.create(12, dto);
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          village_id: 12,
          reference_year: 1945,
          population: 640,
          source_id: 3,
          type_of_figure: 'census',
          notes: 'village statistics',
        }),
        manager,
      );
      expect(verification.request).toHaveBeenCalledWith(
        'population-record',
        42,
        manager,
      );
    });

    it('accepts a population of zero (a depopulated village)', async () => {
      await expect(
        service.create(12, { ...dto, population: 0 }),
      ).resolves.toBeDefined();
    });

    it('answers 404 when the village does not exist', async () => {
      repo.villageExists.mockResolvedValue(false);
      await expect(service.create(99, dto)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('answers 400 on the sourceId field when the source does not exist', async () => {
      sources.assertExists.mockRejectedValue(new NotFoundError('Source', 3));
      const error = await service.create(12, dto).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ValidationFailedError);
      expect((error as ValidationFailedError).details?.[0].field).toBe(
        'sourceId',
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects a reference year in the future', async () => {
      const nextYear = new Date().getUTCFullYear() + 1;
      await expect(
        service.create(12, { ...dto, referenceYear: nextYear }),
      ).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects a duplicate of the same village, year, source and kind of figure', async () => {
      repo.findDuplicate.mockResolvedValue(record({ id: 5 }));
      await expect(service.create(12, dto)).rejects.toMatchObject({
        code: 'POPULATION_DUPLICATE',
      });
      await expect(service.create(12, dto)).rejects.toBeInstanceOf(
        ConflictError,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes only the fields sent and sends the record back to review', async () => {
      await service.update(7, { population: 700 });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 7,
          population: 700,
          reference_year: 1945,
          source_id: 3,
        }),
        manager,
      );
      expect(verification.markChanged).toHaveBeenCalledWith(
        'population-record',
        7,
        manager,
      );
    });

    it('clears optional fields when null is sent', async () => {
      await service.update(7, { typeOfFigure: null, notes: null });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ type_of_figure: null, notes: null }),
        manager,
      );
    });

    it('excludes the record itself from the duplicate check', async () => {
      await service.update(7, { population: 700 });
      expect(repo.findDuplicate).toHaveBeenCalledWith(expect.anything(), 7);
    });

    it('rejects a change that would duplicate another record', async () => {
      repo.findDuplicate.mockResolvedValue(record({ id: 8 }));
      await expect(
        service.update(7, { referenceYear: 1931 }),
      ).rejects.toBeInstanceOf(ConflictError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown record', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(
        service.update(99, { population: 1 }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('remove', () => {
    it('deletes the record and its review entry in one transaction', async () => {
      await service.remove(7);
      expect(verification.remove).toHaveBeenCalledWith(
        'population-record',
        7,
        manager,
      );
      expect(repo.delete).toHaveBeenCalledWith(7, manager);
    });
  });

  describe('audit log', () => {
    it('records a new figure with the whole record, in the same transaction', async () => {
      await service.create(12, { referenceYear: 1945, population: 640, sourceId: 3, typeOfFigure: 'census' });
      expect(audit.record).toHaveBeenCalledWith(
        { entityType: 'population-record', entityId: 42, action: 'create', after: expect.objectContaining({ population: 640 }) },
        manager,
      );
    });

    it('gives the audit log the record before and after a change', async () => {
      await service.update(7, { population: 700 });
      const [change, tx] = audit.record.mock.calls[0];
      expect(tx).toBe(manager);
      expect(change).toMatchObject({ entityType: 'population-record', entityId: 7, action: 'update' });
      expect(change.before).toMatchObject({ population: 640 });
      expect(change.after).toMatchObject({ population: 700 });
    });

    it('keeps the last version of a deleted figure', async () => {
      await service.remove(7);
      expect(audit.record).toHaveBeenCalledWith(
        { entityType: 'population-record', entityId: 7, action: 'delete', before: expect.objectContaining({ population: 640 }) },
        manager,
      );
    });

    it('writes nothing when the change is rejected', async () => {
      repo.findDuplicate.mockResolvedValue({ id: 8 } as PopulationRecord);
      await expect(service.update(7, { population: 1 })).rejects.toBeInstanceOf(ConflictError);
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('listForVillage', () => {
    const query = { page: 1, limit: 20 };

    it('flags records whose year and kind of figure have disagreeing sources', async () => {
      repo.findPage.mockResolvedValue([
        [
          record({ id: 1, reference_year: 1945, population: 640 }),
          record({ id: 2, reference_year: 1931, population: 500 }),
        ],
        2,
      ]);
      repo.findConflictKeys.mockResolvedValue(new Set(['1945|census']));

      const result = await service.listForVillage(12, query);

      expect(result.data.map((r) => [r.id, r.conflicting])).toEqual([
        [1, true],
        [2, false],
      ]);
      expect(result.meta).toEqual({
        page: 1,
        limit: 20,
        totalItems: 2,
        totalPages: 1,
      });
    });

    it('sorts by year ascending by default', async () => {
      repo.findPage.mockResolvedValue([[], 0]);
      await service.listForVillage(12, query);
      expect(repo.findPage).toHaveBeenCalledWith(
        12,
        expect.any(Object),
        query,
        [{ field: 'referenceYear', direction: 'ASC' }],
      );
    });

    it('rejects an inverted year range', async () => {
      await expect(
        service.listForVillage(12, { ...query, yearFrom: 1948, yearTo: 1922 }),
      ).rejects.toBeInstanceOf(ValidationFailedError);
    });

    it('answers 404 for an unknown village', async () => {
      repo.villageExists.mockResolvedValue(false);
      await expect(service.listForVillage(99, query)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });
  });
});
