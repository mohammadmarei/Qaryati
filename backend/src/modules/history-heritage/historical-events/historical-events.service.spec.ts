import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../../common';
import type { AuditLogService } from '../../audit-log';
import type { VerificationService } from '../../sources-provenance';
import type { HistoricalEvent } from '../entities/historical-event.entity';
import type { SourceReference } from '../support/source-reference';
import type { VillageLookup } from '../support/village-lookup';
import type { ListHistoricalEventsQueryDto } from './dto/list-historical-events-query.dto';
import type { HistoricalEventsRepository } from './historical-events.repository';
import { HistoricalEventsService } from './historical-events.service';

function event(fields: Partial<HistoricalEvent> = {}): HistoricalEvent {
  return {
    id: 7,
    village_id: 3,
    title_ar: 'بناء محطة القطار',
    title_eng: 'Railway station built',
    description_ar: null,
    description_eng: null,
    event_date: '1890-01-01',
    source_id: 2,
    created_at: new Date('2026-10-20T10:00:00Z'),
    updated_at: new Date('2026-10-20T10:00:00Z'),
    ...fields,
  } as HistoricalEvent;
}

const listQuery = (fields: Partial<ListHistoricalEventsQueryDto> = {}) =>
  ({ page: 1, limit: 20, ...fields }) as ListHistoricalEventsQueryDto;

describe('HistoricalEventsService', () => {
  let repo: jest.Mocked<HistoricalEventsRepository>;
  let villages: jest.Mocked<VillageLookup>;
  let sources: jest.Mocked<SourceReference>;
  let verification: jest.Mocked<VerificationService>;
  let audit: jest.Mocked<AuditLogService>;
  let service: HistoricalEventsService;
  const manager = { tx: true };

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => event({ id })),
      findPage: jest.fn(async () => [[event({ id: 1 }), event({ id: 2 })], 2]),
      findDuplicate: jest.fn(async () => null),
      findConflictingIds: jest.fn(async () => new Set<number>()),
      create: jest.fn((fields: Partial<HistoricalEvent>) => ({ ...fields }) as HistoricalEvent),
      save: jest.fn(async (e: HistoricalEvent) => ({ ...e, id: e.id ?? 42 })),
      delete: jest.fn(),
    } as unknown as jest.Mocked<HistoricalEventsRepository>;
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
    service = new HistoricalEventsService(dataSource, repo, villages, sources, verification, audit);
  });

  describe('listForVillage', () => {
    it('defaults to a timeline sorted by date and marks conflicting events', async () => {
      repo.findConflictingIds.mockResolvedValue(new Set([2]));
      const page = await service.listForVillage(3, listQuery());

      expect(repo.findPage).toHaveBeenCalledWith(
        3,
        expect.any(Object),
        expect.any(Object),
        [{ field: 'eventDate', direction: 'ASC' }],
      );
      expect(page.data.map((e) => [e.id, e.conflicting])).toEqual([
        [1, false],
        [2, true],
      ]);
      expect(page.data[0].eventDate).toBe('1890-01-01');
    });

    it('is 400 when fromYear is after toYear', async () => {
      await expect(
        service.listForVillage(3, listQuery({ fromYear: 1950, toYear: 1900 })),
      ).rejects.toBeInstanceOf(ValidationFailedError);
      expect(repo.findPage).not.toHaveBeenCalled();
    });

    it('is 400 on an unknown sort field', async () => {
      await expect(service.listForVillage(3, listQuery({ sort: 'password' }))).rejects.toBeInstanceOf(
        ValidationFailedError,
      );
    });

    it('is 404 when the village does not exist', async () => {
      villages.exists.mockResolvedValue(false);
      await expect(service.listForVillage(99, listQuery())).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('create', () => {
    it('saves a normalized event, queues it for review and audits it', async () => {
      await service.create(3, {
        titleAr: '  بناء   المحطة ',
        titleEng: '  ',
        descriptionAr: '  سطر أول\nسطر ثان ',
        eventDate: '1890-05-01',
        sourceId: 2,
      });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          village_id: 3,
          title_ar: 'بناء المحطة',
          title_eng: null,
          description_ar: 'سطر أول\nسطر ثان',
          event_date: '1890-05-01',
          source_id: 2,
        }),
        manager,
      );
      expect(verification.request).toHaveBeenCalledWith('historical-event', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'historical-event', action: 'create' }),
        manager,
      );
    });

    it('accepts an undated event without a source', async () => {
      await service.create(3, { titleAr: 'استخدام الينابيع للري' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ event_date: null, source_id: null }),
        manager,
      );
      expect(sources.assertExists).not.toHaveBeenCalled();
    });

    it('is 400 on a date in the future or a day that does not exist', async () => {
      await expect(service.create(3, { titleAr: 'x', eventDate: '2999-01-01' })).rejects.toBeInstanceOf(
        ValidationFailedError,
      );
      await expect(service.create(3, { titleAr: 'x', eventDate: '2023-02-30' })).rejects.toBeInstanceOf(
        ValidationFailedError,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('is 404 when the village does not exist', async () => {
      villages.exists.mockResolvedValue(false);
      await expect(service.create(99, { titleAr: 'x' })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('is 409 when the same event, date and source is already stored', async () => {
      repo.findDuplicate.mockResolvedValue(event({ id: 3 }));
      await expect(
        service.create(3, { titleAr: 'بناء محطة القطار', eventDate: '1890-01-01', sourceId: 2 }),
      ).rejects.toMatchObject({ code: 'HISTORICAL_EVENT_DUPLICATE' });
    });

    it('rejects a duplicate with a ConflictError and saves nothing', async () => {
      repo.findDuplicate.mockResolvedValue(event({ id: 3 }));
      await expect(service.create(3, { titleAr: 'بناء محطة القطار' })).rejects.toBeInstanceOf(ConflictError);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes only the sent fields and sends the event back to review', async () => {
      await service.update(7, { titleEng: 'Station built' });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ title_ar: 'بناء محطة القطار', title_eng: 'Station built' }),
        manager,
      );
      expect(verification.markChanged).toHaveBeenCalledWith('historical-event', 7, manager);
    });

    it('excludes the event itself when checking for duplicates', async () => {
      await service.update(7, { eventDate: '1891-01-01' });
      expect(repo.findDuplicate).toHaveBeenCalledWith(
        expect.objectContaining({ event_date: '1891-01-01' }),
        7,
      );
    });

    it('clears the date and the source with null', async () => {
      await service.update(7, { eventDate: null, sourceId: null });
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ event_date: null, source_id: null }),
        manager,
      );
    });

    it('records the old and new values in the audit log', async () => {
      await service.update(7, { titleAr: 'عنوان جديد' });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'update',
          before: expect.objectContaining({ title_ar: 'بناء محطة القطار' }),
          after: expect.objectContaining({ title_ar: 'عنوان جديد' }),
        }),
        manager,
      );
    });
  });

  describe('remove', () => {
    it('is 404 for an unknown event', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('deletes the event and its review entry together', async () => {
      await service.remove(7);
      expect(verification.remove).toHaveBeenCalledWith('historical-event', 7, manager);
      expect(repo.delete).toHaveBeenCalledWith(7, manager);
    });
  });
});
