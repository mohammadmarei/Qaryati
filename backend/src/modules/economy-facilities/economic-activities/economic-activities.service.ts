import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ConflictError,
  NotFoundError,
  parseSort,
  toPaginated,
  type Paginated,
} from '../../../common';
import { AuditLogService } from '../../audit-log';
import { VerificationService } from '../../sources-provenance';
import { normalizeOptionalText, normalizeText } from '../economy-rules';
import type { EconomicActivity } from '../entities/economic-activity.entity';
import { SourceReference } from '../support/source-reference';
import { VillageLookup } from '../support/village-lookup';
import type { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import {
  toEconomicActivityResponse,
  type EconomicActivityResponse,
} from './dto/economic-activity.response';
import {
  ECONOMIC_ACTIVITY_SORT_FIELDS,
  type ListEconomicActivitiesQueryDto,
} from './dto/list-economic-activities-query.dto';
import type { UpdateEconomicActivityDto } from './dto/update-economic-activity.dto';
import { EconomicActivitiesRepository } from './economic-activities.repository';

/**
 * Local economic activities of a village (ADR-0009).
 *
 * Rules:
 * - the Arabic name is required; the source is optional (descriptive text, ADR-0008) but must exist if given;
 * - the same village does not list the same activity twice (409), compared without regard to hamza or diacritics;
 * - every new or changed activity goes to the review queue, and every change is written to the audit log,
 *   both in the same transaction as the change;
 * - an activity cannot move to another village.
 */
@Injectable()
export class EconomicActivitiesService {
  private readonly logger = new Logger(EconomicActivitiesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly activities: EconomicActivitiesRepository,
    private readonly villages: VillageLookup,
    private readonly sources: SourceReference,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async listForVillage(
    villageId: number,
    query: ListEconomicActivitiesQueryDto,
  ): Promise<Paginated<EconomicActivityResponse>> {
    await this.assertVillage(villageId);
    const sort = parseSort(query.sort, ECONOMIC_ACTIVITY_SORT_FIELDS, [
      { field: 'nameAr', direction: 'ASC' },
    ]);
    const [rows, total] = await this.activities.findPage(
      villageId,
      { q: query.q, sourceId: query.sourceId },
      query,
      sort,
    );
    const statuses = await this.verification.summariesFor(
      'economic-activity',
      rows.map((r) => r.id),
    );
    return toPaginated(
      rows.map((r) => toEconomicActivityResponse(r, statuses.get(r.id) ?? null)),
      total,
      query,
    );
  }

  async get(id: number): Promise<EconomicActivityResponse> {
    const activity = await this.findOrFail(id);
    return toEconomicActivityResponse(
      activity,
      await this.verification.summaryFor('economic-activity', id),
    );
  }

  async create(
    villageId: number,
    dto: CreateEconomicActivityDto,
  ): Promise<EconomicActivityResponse> {
    await this.assertVillage(villageId);
    if (dto.sourceId !== undefined) await this.sources.assertExists(dto.sourceId);

    const activity = this.activities.create({
      village_id: villageId,
      name_ar: normalizeText(dto.nameAr),
      name_eng: normalizeOptionalText(dto.nameEng),
      source_id: dto.sourceId ?? null,
    });
    await this.checkRules(activity);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.activities.save(activity, manager);
      await this.verification.request('economic-activity', created.id, manager);
      await this.audit.record(
        {
          entityType: 'economic-activity',
          entityId: created.id,
          action: 'create',
          after: created,
        },
        manager,
      );
      return created;
    });

    this.logger.log({ msg: 'Economic activity created', activityId: saved.id, villageId });
    return this.get(saved.id);
  }

  async update(
    id: number,
    dto: UpdateEconomicActivityDto,
  ): Promise<EconomicActivityResponse> {
    const activity = await this.findOrFail(id);
    const before = { ...activity };

    if (dto.sourceId !== undefined && dto.sourceId !== null)
      await this.sources.assertExists(dto.sourceId);
    if (dto.nameAr !== undefined) activity.name_ar = normalizeText(dto.nameAr);
    if (dto.nameEng !== undefined) activity.name_eng = normalizeOptionalText(dto.nameEng);
    if (dto.sourceId !== undefined) activity.source_id = dto.sourceId;
    await this.checkRules(activity, id);

    await this.dataSource.transaction(async (manager) => {
      await this.activities.save(activity, manager);
      await this.verification.markChanged('economic-activity', id, manager);
      await this.audit.record(
        {
          entityType: 'economic-activity',
          entityId: id,
          action: 'update',
          before,
          after: activity,
        },
        manager,
      );
    });

    this.logger.log({
      msg: 'Economic activity updated',
      activityId: id,
      fields: Object.keys(dto),
    });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const activity = await this.findOrFail(id);

    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('economic-activity', id, manager);
      await this.activities.delete(id, manager);
      await this.audit.record(
        {
          entityType: 'economic-activity',
          entityId: id,
          action: 'delete',
          before: activity,
        },
        manager,
      );
    });

    this.logger.log({ msg: 'Economic activity deleted', activityId: id });
  }

  private async findOrFail(id: number): Promise<EconomicActivity> {
    const activity = await this.activities.findById(id);
    if (!activity) throw new NotFoundError('Economic activity', id);
    return activity;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.villages.exists(villageId)))
      throw new NotFoundError('Village', villageId);
  }

  private async checkRules(
    activity: EconomicActivity,
    excludeId?: number,
  ): Promise<void> {
    if (activity.name_ar === null) return;
    const duplicate = await this.activities.findDuplicate(
      activity.village_id,
      activity.name_ar,
      excludeId,
    );
    if (duplicate) {
      throw new ConflictError(
        `Economic activity ${duplicate.id} already lists this activity for the village; update it instead`,
        'ECONOMIC_ACTIVITY_DUPLICATE',
      );
    }
  }
}
