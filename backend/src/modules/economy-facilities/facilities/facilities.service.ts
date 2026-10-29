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
import {
  checkCountHasSource,
  formatCount,
  normalizeFacilityType,
  normalizeOptionalText,
  normalizeText,
  parseCount,
} from '../economy-rules';
import type { Facility } from '../entities/facility.entity';
import { SourceReference } from '../support/source-reference';
import { VillageLookup } from '../support/village-lookup';
import type { CreateFacilityDto } from './dto/create-facility.dto';
import { toFacilityResponse, type FacilityResponse } from './dto/facility.response';
import {
  FACILITY_SORT_FIELDS,
  type ListFacilitiesQueryDto,
} from './dto/list-facilities-query.dto';
import type { UpdateFacilityDto } from './dto/update-facility.dto';
import { FacilitiesRepository } from './facilities.repository';

/**
 * Public facilities of a village: schools, clinics, mosques, and so on (ADR-0009).
 *
 * Rules:
 * - the Arabic name is required; the type is written lowercase with hyphens;
 * - a count is a whole number from 1 and needs a source (ADR-0008, decision 8);
 * - the same village, name, type and source is stored once (409);
 * - two sources may report different counts for the same facility: both are kept,
 *   flagged `conflicting`, and never overwrite each other;
 * - every new or changed facility goes to the review queue, and every change is written to the audit log,
 *   both in the same transaction as the change;
 * - a facility cannot move to another village.
 */
@Injectable()
export class FacilitiesService {
  private readonly logger = new Logger(FacilitiesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly facilities: FacilitiesRepository,
    private readonly villages: VillageLookup,
    private readonly sources: SourceReference,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async listForVillage(
    villageId: number,
    query: ListFacilitiesQueryDto,
  ): Promise<Paginated<FacilityResponse>> {
    await this.assertVillage(villageId);
    const sort = parseSort(query.sort, FACILITY_SORT_FIELDS, [
      { field: 'type', direction: 'ASC' },
      { field: 'nameAr', direction: 'ASC' },
    ]);
    const [rows, total] = await this.facilities.findPage(
      villageId,
      { q: query.q, type: query.type, sourceId: query.sourceId },
      query,
      sort,
    );

    const [conflicting, statuses] = await Promise.all([
      this.facilities.findConflictingIds(villageId),
      this.verification.summariesFor(
        'facility',
        rows.map((r) => r.id),
      ),
    ]);

    return toPaginated(
      rows.map((r) =>
        toFacilityResponse(r, conflicting.has(r.id), statuses.get(r.id) ?? null),
      ),
      total,
      query,
    );
  }

  async get(id: number): Promise<FacilityResponse> {
    const facility = await this.findOrFail(id);
    const [conflicting, status] = await Promise.all([
      this.facilities.findConflictingIds(facility.village_id),
      this.verification.summaryFor('facility', id),
    ]);
    return toFacilityResponse(facility, conflicting.has(id), status);
  }

  async create(villageId: number, dto: CreateFacilityDto): Promise<FacilityResponse> {
    await this.assertVillage(villageId);
    if (dto.sourceId !== undefined) await this.sources.assertExists(dto.sourceId);

    const facility = this.facilities.create({
      village_id: villageId,
      name_ar: normalizeText(dto.nameAr),
      name_eng: normalizeOptionalText(dto.nameEng),
      type: normalizeFacilityType(dto.type),
      count: formatCount(dto.count ?? null),
      source_id: dto.sourceId ?? null,
    });
    await this.checkRules(facility);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.facilities.save(facility, manager);
      await this.verification.request('facility', created.id, manager);
      await this.audit.record(
        { entityType: 'facility', entityId: created.id, action: 'create', after: created },
        manager,
      );
      return created;
    });

    this.logger.log({ msg: 'Facility created', facilityId: saved.id, villageId });
    return this.get(saved.id);
  }

  async update(id: number, dto: UpdateFacilityDto): Promise<FacilityResponse> {
    const facility = await this.findOrFail(id);
    const before = { ...facility };

    if (dto.sourceId !== undefined && dto.sourceId !== null)
      await this.sources.assertExists(dto.sourceId);
    if (dto.nameAr !== undefined) facility.name_ar = normalizeText(dto.nameAr);
    if (dto.nameEng !== undefined) facility.name_eng = normalizeOptionalText(dto.nameEng);
    if (dto.type !== undefined) facility.type = normalizeFacilityType(dto.type);
    if (dto.count !== undefined) facility.count = formatCount(dto.count);
    if (dto.sourceId !== undefined) facility.source_id = dto.sourceId;
    await this.checkRules(facility, id);

    await this.dataSource.transaction(async (manager) => {
      await this.facilities.save(facility, manager);
      await this.verification.markChanged('facility', id, manager);
      await this.audit.record(
        { entityType: 'facility', entityId: id, action: 'update', before, after: facility },
        manager,
      );
    });

    this.logger.log({ msg: 'Facility updated', facilityId: id, fields: Object.keys(dto) });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const facility = await this.findOrFail(id);

    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('facility', id, manager);
      await this.facilities.delete(id, manager);
      await this.audit.record(
        { entityType: 'facility', entityId: id, action: 'delete', before: facility },
        manager,
      );
    });

    this.logger.log({ msg: 'Facility deleted', facilityId: id });
  }

  private async findOrFail(id: number): Promise<Facility> {
    const facility = await this.facilities.findById(id);
    if (!facility) throw new NotFoundError('Facility', id);
    return facility;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.villages.exists(villageId)))
      throw new NotFoundError('Village', villageId);
  }

  private async checkRules(facility: Facility, excludeId?: number): Promise<void> {
    const missingSource = checkCountHasSource(
      parseCount(facility.count),
      facility.source_id,
    );
    if (missingSource) throw new ValidationFailedError([missingSource]);

    const duplicate = await this.facilities.findDuplicate(facility, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Facility ${duplicate.id} already lists this facility for the village, type and source; update it instead`,
        'FACILITY_DUPLICATE',
      );
    }
  }
}
