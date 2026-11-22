import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, parseSort, toPaginated, type Paginated } from '../../../common';
import { AuditLogService } from '../../audit-log';
import { VerificationService } from '../../sources-provenance';
import type { CulturalPractice } from '../entities/cultural-practice.entity';
import { normalizeDescription, normalizeOptionalText, normalizeText } from '../heritage-rules';
import { SourceReference } from '../support/source-reference';
import { VillageLookup } from '../support/village-lookup';
import type { CreateCulturalPracticeDto } from './dto/create-cultural-practice.dto';
import { toCulturalPracticeResponse, type CulturalPracticeResponse } from './dto/cultural-practice.response';
import { CULTURAL_PRACTICE_SORT_FIELDS, type ListCulturalPracticesQueryDto } from './dto/list-cultural-practices-query.dto';
import type { UpdateCulturalPracticeDto } from './dto/update-cultural-practice.dto';
import { CulturalPracticesRepository } from './cultural-practices.repository';

/**
 * Cultural characteristics of a village: traditional crafts, foods, agricultural practices, customs, music
 * and dance, dress (course spec, section 4).
 *
 * Rules:
 * - the category is one of a fixed list (checked by the API and by the database) and the Arabic name is
 *   required; a source is optional, as for other descriptive text (ADR-0008, decision 8);
 * - the same village, category and name is stored once (409);
 * - every new or changed practice goes to the review queue, and every change is written to the audit log,
 *   both in the same transaction as the change;
 * - a practice cannot move to another village.
 */
@Injectable()
export class CulturalPracticesService {
  private readonly logger = new Logger(CulturalPracticesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly practices: CulturalPracticesRepository,
    private readonly villages: VillageLookup,
    private readonly sources: SourceReference,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async listForVillage(villageId: number, query: ListCulturalPracticesQueryDto): Promise<Paginated<CulturalPracticeResponse>> {
    await this.assertVillage(villageId);
    const sort = parseSort(query.sort, CULTURAL_PRACTICE_SORT_FIELDS, [
      { field: 'category', direction: 'ASC' },
      { field: 'nameAr', direction: 'ASC' },
    ]);
    const [rows, total] = await this.practices.findPage(villageId, { q: query.q, category: query.category }, query, sort);
    const statuses = await this.verification.summariesFor('cultural-practice', rows.map((r) => r.id));
    return toPaginated(rows.map((r) => toCulturalPracticeResponse(r, statuses.get(r.id) ?? null)), total, query);
  }

  async get(id: number): Promise<CulturalPracticeResponse> {
    const practice = await this.findOrFail(id);
    return toCulturalPracticeResponse(practice, await this.verification.summaryFor('cultural-practice', id));
  }

  async create(villageId: number, dto: CreateCulturalPracticeDto): Promise<CulturalPracticeResponse> {
    await this.assertVillage(villageId);
    if (dto.sourceId !== undefined) await this.sources.assertExists(dto.sourceId);

    const practice = this.practices.create({
      village_id: villageId,
      category: dto.category,
      name_ar: normalizeText(dto.nameAr),
      name_eng: normalizeOptionalText(dto.nameEng),
      description_ar: normalizeDescription(dto.descriptionAr),
      description_eng: normalizeDescription(dto.descriptionEng),
      source_id: dto.sourceId ?? null,
    });
    await this.checkDuplicate(practice);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.practices.save(practice, manager);
      await this.verification.request('cultural-practice', created.id, manager);
      await this.audit.record({ entityType: 'cultural-practice', entityId: created.id, action: 'create', after: created }, manager);
      return created;
    });

    this.logger.log({ msg: 'Cultural practice created', culturalPracticeId: saved.id, villageId });
    return this.get(saved.id);
  }

  async update(id: number, dto: UpdateCulturalPracticeDto): Promise<CulturalPracticeResponse> {
    const practice = await this.findOrFail(id);
    const before = { ...practice };

    if (dto.sourceId !== undefined && dto.sourceId !== null) await this.sources.assertExists(dto.sourceId);
    if (dto.category !== undefined) practice.category = dto.category;
    if (dto.nameAr !== undefined) practice.name_ar = normalizeText(dto.nameAr);
    if (dto.nameEng !== undefined) practice.name_eng = normalizeOptionalText(dto.nameEng);
    if (dto.descriptionAr !== undefined) practice.description_ar = normalizeDescription(dto.descriptionAr);
    if (dto.descriptionEng !== undefined) practice.description_eng = normalizeDescription(dto.descriptionEng);
    if (dto.sourceId !== undefined) practice.source_id = dto.sourceId;
    await this.checkDuplicate(practice, id);

    await this.dataSource.transaction(async (manager) => {
      await this.practices.save(practice, manager);
      await this.verification.markChanged('cultural-practice', id, manager);
      await this.audit.record({ entityType: 'cultural-practice', entityId: id, action: 'update', before, after: practice }, manager);
    });

    this.logger.log({ msg: 'Cultural practice updated', culturalPracticeId: id, fields: Object.keys(dto) });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const practice = await this.findOrFail(id);
    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('cultural-practice', id, manager);
      await this.practices.delete(id, manager);
      await this.audit.record({ entityType: 'cultural-practice', entityId: id, action: 'delete', before: practice }, manager);
    });
    this.logger.log({ msg: 'Cultural practice deleted', culturalPracticeId: id });
  }

  private async findOrFail(id: number): Promise<CulturalPractice> {
    const practice = await this.practices.findById(id);
    if (!practice) throw new NotFoundError('Cultural practice', id);
    return practice;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.villages.exists(villageId))) throw new NotFoundError('Village', villageId);
  }

  private async checkDuplicate(practice: CulturalPractice, excludeId?: number): Promise<void> {
    const duplicate = await this.practices.findDuplicate(practice, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Cultural practice ${duplicate.id} already lists this practice for the village; update it instead`,
        'CULTURAL_PRACTICE_DUPLICATE',
      );
    }
  }
}
