import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ConflictError,
  NotFoundError,
  parseSort,
  toPaginated,
  ValidationFailedError,
  type Paginated,
} from '../../../common';
import { AuditLogService } from '../../audit-log';
import { VerificationService } from '../../sources-provenance';
import type { HistoricalEvent } from '../entities/historical-event.entity';
import {
  checkEventDate,
  normalizeDescription,
  normalizeOptionalText,
  normalizeText,
} from '../heritage-rules';
import { SourceReference } from '../support/source-reference';
import { VillageLookup } from '../support/village-lookup';
import type { CreateHistoricalEventDto } from './dto/create-historical-event.dto';
import {
  toHistoricalEventResponse,
  type HistoricalEventResponse,
} from './dto/historical-event.response';
import {
  HISTORICAL_EVENT_SORT_FIELDS,
  type ListHistoricalEventsQueryDto,
} from './dto/list-historical-events-query.dto';
import type { UpdateHistoricalEventDto } from './dto/update-historical-event.dto';
import { HistoricalEventsRepository } from './historical-events.repository';

/**
 * Historical events of a village: its timeline (ADR-0010).
 *
 * Rules:
 * - the Arabic title is required; the date is optional and, when given, is a real day from year 1000
 *   that is not in the future;
 * - `fromYear` must not be after `toYear`;
 * - the same village, title, date and source is stored once (409);
 * - two sources may give different dates for the same event (same title): both are kept,
 *   flagged `conflicting`, and never overwrite each other (ADR-0008);
 * - every new or changed event goes to the review queue, and every change is written to the audit log,
 *   both in the same transaction as the change;
 * - an event cannot move to another village.
 */
@Injectable()
export class HistoricalEventsService {
  private readonly logger = new Logger(HistoricalEventsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly events: HistoricalEventsRepository,
    private readonly villages: VillageLookup,
    private readonly sources: SourceReference,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async listForVillage(
    villageId: number,
    query: ListHistoricalEventsQueryDto,
  ): Promise<Paginated<HistoricalEventResponse>> {
    if (query.fromYear !== undefined && query.toYear !== undefined && query.fromYear > query.toYear) {
      throw new ValidationFailedError([
        { field: 'fromYear', messages: ['fromYear must not be after toYear'] },
      ]);
    }
    await this.assertVillage(villageId);
    const sort = parseSort(query.sort, HISTORICAL_EVENT_SORT_FIELDS, [
      { field: 'eventDate', direction: 'ASC' },
    ]);
    const [rows, total] = await this.events.findPage(
      villageId,
      { q: query.q, fromYear: query.fromYear, toYear: query.toYear, sourceId: query.sourceId },
      query,
      sort,
    );

    const [conflicting, statuses] = await Promise.all([
      this.events.findConflictingIds(villageId),
      this.verification.summariesFor(
        'historical-event',
        rows.map((r) => r.id),
      ),
    ]);

    return toPaginated(
      rows.map((r) =>
        toHistoricalEventResponse(r, conflicting.has(r.id), statuses.get(r.id) ?? null),
      ),
      total,
      query,
    );
  }

  async get(id: number): Promise<HistoricalEventResponse> {
    const event = await this.findOrFail(id);
    const [conflicting, status] = await Promise.all([
      this.events.findConflictingIds(event.village_id),
      this.verification.summaryFor('historical-event', id),
    ]);
    return toHistoricalEventResponse(event, conflicting.has(id), status);
  }

  async create(villageId: number, dto: CreateHistoricalEventDto): Promise<HistoricalEventResponse> {
    await this.assertVillage(villageId);
    if (dto.sourceId !== undefined) await this.sources.assertExists(dto.sourceId);

    const event = this.events.create({
      village_id: villageId,
      title_ar: normalizeText(dto.titleAr),
      title_eng: normalizeOptionalText(dto.titleEng),
      description_ar: normalizeDescription(dto.descriptionAr),
      description_eng: normalizeDescription(dto.descriptionEng),
      event_date: dto.eventDate ?? null,
      source_id: dto.sourceId ?? null,
    });
    await this.checkRules(event);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.events.save(event, manager);
      await this.verification.request('historical-event', created.id, manager);
      await this.audit.record(
        { entityType: 'historical-event', entityId: created.id, action: 'create', after: created },
        manager,
      );
      return created;
    });

    this.logger.log({ msg: 'Historical event created', eventId: saved.id, villageId });
    return this.get(saved.id);
  }

  async update(id: number, dto: UpdateHistoricalEventDto): Promise<HistoricalEventResponse> {
    const event = await this.findOrFail(id);
    const before = { ...event };

    if (dto.sourceId !== undefined && dto.sourceId !== null)
      await this.sources.assertExists(dto.sourceId);
    if (dto.titleAr !== undefined) event.title_ar = normalizeText(dto.titleAr);
    if (dto.titleEng !== undefined) event.title_eng = normalizeOptionalText(dto.titleEng);
    if (dto.descriptionAr !== undefined) event.description_ar = normalizeDescription(dto.descriptionAr);
    if (dto.descriptionEng !== undefined)
      event.description_eng = normalizeDescription(dto.descriptionEng);
    if (dto.eventDate !== undefined) event.event_date = dto.eventDate;
    if (dto.sourceId !== undefined) event.source_id = dto.sourceId;
    await this.checkRules(event, id);

    await this.dataSource.transaction(async (manager) => {
      await this.events.save(event, manager);
      await this.verification.markChanged('historical-event', id, manager);
      await this.audit.record(
        { entityType: 'historical-event', entityId: id, action: 'update', before, after: event },
        manager,
      );
    });

    this.logger.log({ msg: 'Historical event updated', eventId: id, fields: Object.keys(dto) });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const event = await this.findOrFail(id);

    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('historical-event', id, manager);
      await this.events.delete(id, manager);
      await this.audit.record(
        { entityType: 'historical-event', entityId: id, action: 'delete', before: event },
        manager,
      );
    });

    this.logger.log({ msg: 'Historical event deleted', eventId: id });
  }

  private async findOrFail(id: number): Promise<HistoricalEvent> {
    const event = await this.events.findById(id);
    if (!event) throw new NotFoundError('Historical event', id);
    return event;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.villages.exists(villageId))) throw new NotFoundError('Village', villageId);
  }

  private async checkRules(event: HistoricalEvent, excludeId?: number): Promise<void> {
    const badDate = checkEventDate(event.event_date);
    if (badDate) throw new ValidationFailedError([badDate]);

    const duplicate = await this.events.findDuplicate(event, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Historical event ${duplicate.id} already lists this event for the village, date and source; update it instead`,
        'HISTORICAL_EVENT_DUPLICATE',
      );
    }
  }
}
