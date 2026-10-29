import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BusinessRuleError, ConflictError, ValidationFailedError, type ErrorDetail } from '../../common';
import { AuditLogService } from '../audit-log';
import { VerificationService } from '../sources-provenance';
import { VillageRepository } from './village.repository';
import { QueryVillagesDto } from './dto/query-villages.dto';
import type { CreateVillageDto } from './dto/create-village.dto';
import type { UpdateVillageDto } from './dto/update-village.dto';
import { MIN_SEARCH_WORD_LENGTH, toFulltextQuery } from './search/search-normalization';
import { VillageSearchIndex } from './search/village-search-index';
import type { Village } from './entities/village.entity';
import {
  checkCoordinatePair,
  missingForPublishing,
  normalizeLongText,
  normalizeOptionalText,
  normalizeText,
  toDecimal,
} from './village-rules';

/**
 * Villages: reading (list, search, details) and writing (create, edit, delete).
 *
 * Writing rules (ADR-0008):
 * - a new village is a `draft`; only an update can publish it, and publishing needs a name, a governorate
 *   and coordinates (422 with the missing fields otherwise; decision 9);
 * - the same name in the same governorate is stored once (409);
 * - latitude and longitude come together; a missing value is `null`, never `0` (decision 7);
 * - every change goes back to the review queue and is written to the audit log with the old and new value,
 *   both in the same transaction as the change (decision 3, ADR-0006);
 * - a village that still has content cannot be deleted (409): its records, and their review entries, are
 *   removed one by one through their own modules so each removal is audited.
 */
@Injectable()
export class VillageService {
  private readonly logger = new Logger(VillageService.name);

  constructor(
    private readonly villageRepository: VillageRepository,
    private readonly dataSource: DataSource,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
    private readonly searchIndex: VillageSearchIndex,
  ) {}

  async findAll(query: QueryVillagesDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));

    if (query.governorateId !== undefined && query.governorateId !== '') {
      const governorateId = Number(query.governorateId);
      if (!Number.isInteger(governorateId) || governorateId < 1) {
        throw new BadRequestException('governorateId must be a positive integer');
      }
    }

    if (query.search?.trim() && toFulltextQuery(query.search) === null) {
      throw new BadRequestException(
        `search needs at least one word of ${MIN_SEARCH_WORD_LENGTH} or more letters`,
      );
    }

    const [villages, total] = await this.villageRepository.findPage(query, { page, limit });

    return {
      data: villages,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const village = await this.villageRepository.findById(id);
    if (!village) {
      throw new NotFoundException(`Village with ID ${id} was not found`);
    }

    const [governorate, names] = await Promise.all([
      this.villageRepository.findGovernorate(id),
      this.villageRepository.findNames(id),
    ]);

    return { ...village, governorate, names };
  }

  async findNames(id: number) {
    if (!(await this.villageRepository.exists(id))) {
      throw new NotFoundException(`Village with ID ${id} was not found`);
    }

    return this.villageRepository.findNames(id);
  }

  async create(dto: CreateVillageDto) {
    if (dto.governorateId !== undefined) await this.assertGovernorate(dto.governorateId);
    this.assertCoordinatePair(dto.latitude, dto.longitude);

    const village = this.villageRepository.create({
      current_name: normalizeText(dto.currentName),
      english_name: normalizeOptionalText(dto.englishName),
      name_origin_ar: normalizeLongText(dto.nameOriginAr),
      name_origin_eng: normalizeLongText(dto.nameOriginEng),
      arabic_description: normalizeLongText(dto.arabicDescription),
      eng_description: normalizeLongText(dto.engDescription),
      historical_overview_ar: normalizeLongText(dto.historicalOverviewAr),
      historical_overview_eng: normalizeLongText(dto.historicalOverviewEng),
      latitude: toDecimal(dto.latitude, 6),
      longitude: toDecimal(dto.longitude, 6),
      governorate_id: dto.governorateId ?? null,
      administrative_area: normalizeOptionalText(dto.administrativeArea),
      elevation_meters: toDecimal(dto.elevationMeters, 2),
      land_area_dunums: toDecimal(dto.landAreaDunums, 3),
      image: dto.image?.trim() || null,
      alt_image: normalizeOptionalText(dto.altImage),
      record_status: 'draft',
    });
    await this.assertNotDuplicate(village);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.villageRepository.save(village, manager);
      await this.verification.request('village', created.id, manager);
      await this.audit.record({ entityType: 'village', entityId: created.id, action: 'create', after: created }, manager);
      return created;
    });

    // The search text is rebuilt from the saved names, so it runs after the commit (it uses its own connection).
    await this.searchIndex.refresh(saved.id);
    this.logger.log({ msg: 'Village created', villageId: saved.id });
    return this.findOne(saved.id);
  }

  async update(id: number, dto: UpdateVillageDto) {
    const village = await this.villageRepository.findById(id);
    if (!village) throw new NotFoundException(`Village with ID ${id} was not found`);
    const before = { ...village };

    if (dto.governorateId !== undefined && dto.governorateId !== null) await this.assertGovernorate(dto.governorateId);
    if (dto.currentName !== undefined) village.current_name = normalizeText(dto.currentName);
    if (dto.englishName !== undefined) village.english_name = normalizeOptionalText(dto.englishName);
    if (dto.nameOriginAr !== undefined) village.name_origin_ar = normalizeLongText(dto.nameOriginAr);
    if (dto.nameOriginEng !== undefined) village.name_origin_eng = normalizeLongText(dto.nameOriginEng);
    if (dto.arabicDescription !== undefined) village.arabic_description = normalizeLongText(dto.arabicDescription);
    if (dto.engDescription !== undefined) village.eng_description = normalizeLongText(dto.engDescription);
    if (dto.historicalOverviewAr !== undefined)
      village.historical_overview_ar = normalizeLongText(dto.historicalOverviewAr);
    if (dto.historicalOverviewEng !== undefined)
      village.historical_overview_eng = normalizeLongText(dto.historicalOverviewEng);
    if (dto.latitude !== undefined) village.latitude = toDecimal(dto.latitude, 6);
    if (dto.longitude !== undefined) village.longitude = toDecimal(dto.longitude, 6);
    if (dto.governorateId !== undefined) village.governorate_id = dto.governorateId;
    if (dto.administrativeArea !== undefined)
      village.administrative_area = normalizeOptionalText(dto.administrativeArea);
    if (dto.elevationMeters !== undefined) village.elevation_meters = toDecimal(dto.elevationMeters, 2);
    if (dto.landAreaDunums !== undefined) village.land_area_dunums = toDecimal(dto.landAreaDunums, 3);
    if (dto.image !== undefined) village.image = dto.image?.trim() || null;
    if (dto.altImage !== undefined) village.alt_image = normalizeOptionalText(dto.altImage);
    if (dto.recordStatus !== undefined) village.record_status = dto.recordStatus;

    this.assertCoordinatePair(toNumber(village.latitude), toNumber(village.longitude));
    this.assertPublishable(village);
    await this.assertNotDuplicate(village, id);

    await this.dataSource.transaction(async (manager) => {
      await this.villageRepository.save(village, manager);
      await this.verification.markChanged('village', id, manager);
      await this.audit.record({ entityType: 'village', entityId: id, action: 'update', before, after: village }, manager);
    });

    if (dto.currentName !== undefined || dto.englishName !== undefined) await this.searchIndex.refresh(id);
    this.logger.log({ msg: 'Village updated', villageId: id, fields: Object.keys(dto) });
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    const village = await this.villageRepository.findById(id);
    if (!village) throw new NotFoundException(`Village with ID ${id} was not found`);

    await this.dataSource.transaction(async (manager) => {
      // Counted inside the transaction that deletes, so content added in between cannot be cascaded away.
      const content = await this.villageRepository.countContent(id, manager);
      if (Object.keys(content).length > 0) {
        throw new ConflictError(
          `Village ${id} still has content (${Object.keys(content).join(', ')}); remove it first`,
          'VILLAGE_HAS_CONTENT',
          Object.entries(content).map(([field, count]) => ({ field, messages: [`${count} record(s)`] })),
        );
      }
      await this.verification.remove('village', id, manager);
      await this.villageRepository.delete(id, manager);
      await this.audit.record({ entityType: 'village', entityId: id, action: 'delete', before: village }, manager);
    });

    this.logger.log({ msg: 'Village deleted', villageId: id });
  }

  private async assertGovernorate(governorateId: number): Promise<void> {
    if (!(await this.villageRepository.governorateExists(governorateId))) {
      // A body that points to a missing governorate is a bad payload (400 on the field), not a missing URL (404).
      throw new ValidationFailedError([{ field: 'governorateId', messages: [`Governorate ${governorateId} does not exist`] }]);
    }
  }

  private assertCoordinatePair(lat: number | null | undefined, lng: number | null | undefined): void {
    const problem: ErrorDetail | null = checkCoordinatePair(lat, lng);
    if (problem) throw new ValidationFailedError([problem]);
  }

  /** ADR-0008, decision 9: a published village has a name, a governorate and coordinates. */
  private assertPublishable(village: Village): void {
    if (village.record_status !== 'published') return;
    const missing = missingForPublishing(village);
    if (missing.length > 0) {
      throw new BusinessRuleError(
        `A village cannot be published without: ${missing.join(', ')}`,
        'VILLAGE_INCOMPLETE',
        missing.map((field) => ({ field, messages: [`${field} is required to publish`] })),
      );
    }
  }

  private async assertNotDuplicate(village: Village, excludeId?: number): Promise<void> {
    const duplicate = await this.villageRepository.findDuplicate(village, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Village ${duplicate.id} already has this name in the same governorate; update it instead`,
        'VILLAGE_DUPLICATE',
      );
    }
  }
}

const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));
