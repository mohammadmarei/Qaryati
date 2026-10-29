import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ConflictError,
  NotFoundError,
  parseSort,
  toPaginated,
  ValidationFailedError,
  type Paginated,
} from '../../common';
import { AuditLogService } from '../audit-log';
import { SourcesService, VerificationService } from '../sources-provenance';
import type { CreatePopulationRecordDto } from './dto/create-population-record.dto';
import {
  POPULATION_SORT_FIELDS,
  type ListPopulationRecordsQueryDto,
} from './dto/list-population-records-query.dto';
import {
  toPopulationRecordResponse,
  type PopulationRecordResponse,
} from './dto/population-record.response';
import type { UpdatePopulationRecordDto } from './dto/update-population-record.dto';
import type { PopulationRecord } from './entities/population-record.entity';
import {
  checkYearNotInFuture,
  conflictKey,
  normalizeFigureType,
} from './population-rules';
import { PopulationRepository } from './population.repository';

/**
 * Population history of a village (ADR-0005).
 *
 * Rules:
 * - a figure has a value (0 or more), a reference year (1800 up to this year) and a source;
 * - the same village, year, source and kind of figure is not stored twice (409);
 * - different sources may report different values for the same year: both are kept,
 *   flagged `conflicting`, and never overwrite each other;
 * - every new or changed record goes to the review queue, and every change is written to the
 *   audit log, in the same transaction (ADR-0006), so each conflicting value shows who entered it;
 * - a record cannot move to another village.
 */
@Injectable()
export class PopulationService {
  private readonly logger = new Logger(PopulationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly records: PopulationRepository,
    private readonly sources: SourcesService,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  /** Population history of one village, oldest first unless `sort` says otherwise. */
  async listForVillage(
    villageId: number,
    query: ListPopulationRecordsQueryDto,
  ): Promise<Paginated<PopulationRecordResponse>> {
    await this.assertVillage(villageId);
    if (
      query.yearFrom !== undefined &&
      query.yearTo !== undefined &&
      query.yearFrom > query.yearTo
    ) {
      throw new ValidationFailedError([
        {
          field: 'yearFrom',
          messages: ['yearFrom must not be greater than yearTo'],
        },
      ]);
    }

    const sort = parseSort(query.sort, POPULATION_SORT_FIELDS, [
      { field: 'referenceYear', direction: 'ASC' },
    ]);
    const [rows, total] = await this.records.findPage(
      villageId,
      {
        yearFrom: query.yearFrom,
        yearTo: query.yearTo,
        sourceId: query.sourceId,
        typeOfFigure: query.typeOfFigure,
      },
      query,
      sort,
    );

    const [conflicts, statuses] = await Promise.all([
      this.records.findConflictKeys(villageId),
      this.verification.summariesFor(
        'population-record',
        rows.map((r) => r.id),
      ),
    ]);

    return toPaginated(
      rows.map((r) =>
        toPopulationRecordResponse(
          r,
          conflicts.has(conflictKey(r.reference_year, r.type_of_figure)),
          statuses.get(r.id) ?? null,
        ),
      ),
      total,
      query,
    );
  }

  async get(id: number): Promise<PopulationRecordResponse> {
    const record = await this.findOrFail(id);
    const [conflicts, status] = await Promise.all([
      this.records.findConflictKeys(record.village_id),
      this.verification.summaryFor('population-record', id),
    ]);
    return toPopulationRecordResponse(
      record,
      conflicts.has(conflictKey(record.reference_year, record.type_of_figure)),
      status,
    );
  }

  async create(
    villageId: number,
    dto: CreatePopulationRecordDto,
  ): Promise<PopulationRecordResponse> {
    await this.assertVillage(villageId);
    await this.assertSource(dto.sourceId);

    const record = this.records.create({
      village_id: villageId,
      reference_year: dto.referenceYear,
      population: dto.population,
      source_id: dto.sourceId,
      type_of_figure: normalizeFigureType(dto.typeOfFigure) ?? null,
      notes: dto.notes?.trim() || null,
    });
    await this.checkRules(record);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.records.save(record, manager);
      await this.verification.request('population-record', created.id, manager);
      await this.audit.record(
        { entityType: 'population-record', entityId: created.id, action: 'create', after: created },
        manager,
      );
      return created;
    });

    this.logger.log({
      msg: 'Population record created',
      recordId: saved.id,
      villageId,
    });
    return this.get(saved.id);
  }

  async update(
    id: number,
    dto: UpdatePopulationRecordDto,
  ): Promise<PopulationRecordResponse> {
    const record = await this.findOrFail(id);
    const before = { ...record };

    if (dto.sourceId !== undefined) await this.assertSource(dto.sourceId);
    if (dto.referenceYear !== undefined)
      record.reference_year = dto.referenceYear;
    if (dto.population !== undefined) record.population = dto.population;
    if (dto.sourceId !== undefined) record.source_id = dto.sourceId;
    if (dto.typeOfFigure !== undefined)
      record.type_of_figure = normalizeFigureType(dto.typeOfFigure) ?? null;
    if (dto.notes !== undefined) record.notes = dto.notes?.trim() || null;
    await this.checkRules(record, id);

    await this.dataSource.transaction(async (manager) => {
      await this.records.save(record, manager);
      await this.verification.markChanged('population-record', id, manager);
      await this.audit.record(
        { entityType: 'population-record', entityId: id, action: 'update', before, after: record },
        manager,
      );
    });

    this.logger.log({
      msg: 'Population record updated',
      recordId: id,
      fields: Object.keys(dto),
    });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const record = await this.findOrFail(id);

    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('population-record', id, manager);
      await this.records.delete(id, manager);
      await this.audit.record(
        { entityType: 'population-record', entityId: id, action: 'delete', before: record },
        manager,
      );
    });

    this.logger.log({ msg: 'Population record deleted', recordId: id });
  }

  private async findOrFail(id: number): Promise<PopulationRecord> {
    const record = await this.records.findById(id);
    if (!record) throw new NotFoundError('Population record', id);
    return record;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.records.villageExists(villageId)))
      throw new NotFoundError('Village', villageId);
  }

  /** A body that points to a missing source is a bad payload (400), not a missing URL (404). */
  private async assertSource(sourceId: number): Promise<void> {
    try {
      await this.sources.assertExists(sourceId);
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw new ValidationFailedError([
          {
            field: 'sourceId',
            messages: [`Source ${sourceId} does not exist`],
          },
        ]);
      }
      throw error;
    }
  }

  private async checkRules(
    record: PopulationRecord,
    excludeId?: number,
  ): Promise<void> {
    const futureYear = checkYearNotInFuture(record.reference_year);
    if (futureYear) throw new ValidationFailedError([futureYear]);

    const duplicate = await this.records.findDuplicate(record, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Population record ${duplicate.id} already reports a figure for this village, year, source and kind of figure; update it instead`,
        'POPULATION_DUPLICATE',
      );
    }
  }
}
