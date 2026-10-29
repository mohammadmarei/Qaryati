import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, parseSort, toPaginated, type Paginated } from '../../../common';
import { AuditLogService } from '../../audit-log';
import { VerificationService } from '../../sources-provenance';
import type { Landmark } from '../entities/landmark.entity';
import {
  normalizeDescription,
  normalizeLandmarkType,
  normalizeOptionalText,
  normalizeText,
} from '../heritage-rules';
import { SourceReference } from '../support/source-reference';
import { VillageLookup } from '../support/village-lookup';
import type { CreateLandmarkDto } from './dto/create-landmark.dto';
import { toLandmarkResponse, type LandmarkResponse } from './dto/landmark.response';
import { LANDMARK_SORT_FIELDS, type ListLandmarksQueryDto } from './dto/list-landmarks-query.dto';
import type { UpdateLandmarkDto } from './dto/update-landmark.dto';
import { LandmarksRepository } from './landmarks.repository';

/**
 * Heritage sites and landmarks of a village: buildings, religious and archaeological sites,
 * natural heritage (ADR-0010).
 *
 * Rules:
 * - the Arabic name is required; the type is written lowercase with underscores;
 * - the image is an http(s) URL or a path on this server, never an uploaded blob;
 * - the same village, name and type is stored once (409): a landmark is one place, so another
 *   reference is cited on the existing record instead of creating a second one;
 * - every new or changed landmark goes to the review queue, and every change is written to the audit log,
 *   both in the same transaction as the change;
 * - a landmark cannot move to another village.
 */
@Injectable()
export class LandmarksService {
  private readonly logger = new Logger(LandmarksService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly landmarks: LandmarksRepository,
    private readonly villages: VillageLookup,
    private readonly sources: SourceReference,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async listForVillage(
    villageId: number,
    query: ListLandmarksQueryDto,
  ): Promise<Paginated<LandmarkResponse>> {
    await this.assertVillage(villageId);
    const sort = parseSort(query.sort, LANDMARK_SORT_FIELDS, [
      { field: 'type', direction: 'ASC' },
      { field: 'nameAr', direction: 'ASC' },
    ]);
    const [rows, total] = await this.landmarks.findPage(
      villageId,
      { q: query.q, type: query.type, sourceId: query.sourceId },
      query,
      sort,
    );

    const statuses = await this.verification.summariesFor(
      'landmark',
      rows.map((r) => r.id),
    );

    return toPaginated(
      rows.map((r) => toLandmarkResponse(r, statuses.get(r.id) ?? null)),
      total,
      query,
    );
  }

  async get(id: number): Promise<LandmarkResponse> {
    const landmark = await this.findOrFail(id);
    return toLandmarkResponse(landmark, await this.verification.summaryFor('landmark', id));
  }

  async create(villageId: number, dto: CreateLandmarkDto): Promise<LandmarkResponse> {
    await this.assertVillage(villageId);
    if (dto.sourceId !== undefined) await this.sources.assertExists(dto.sourceId);

    const landmark = this.landmarks.create({
      village_id: villageId,
      name_ar: normalizeText(dto.nameAr),
      name_eng: normalizeOptionalText(dto.nameEng),
      type: normalizeLandmarkType(dto.type),
      description_ar: normalizeDescription(dto.descriptionAr),
      description_eng: normalizeDescription(dto.descriptionEng),
      images: dto.imageUrl?.trim() || null,
      source_id: dto.sourceId ?? null,
    });
    await this.checkRules(landmark);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.landmarks.save(landmark, manager);
      await this.verification.request('landmark', created.id, manager);
      await this.audit.record(
        { entityType: 'landmark', entityId: created.id, action: 'create', after: created },
        manager,
      );
      return created;
    });

    this.logger.log({ msg: 'Landmark created', landmarkId: saved.id, villageId });
    return this.get(saved.id);
  }

  async update(id: number, dto: UpdateLandmarkDto): Promise<LandmarkResponse> {
    const landmark = await this.findOrFail(id);
    const before = { ...landmark };

    if (dto.sourceId !== undefined && dto.sourceId !== null)
      await this.sources.assertExists(dto.sourceId);
    if (dto.nameAr !== undefined) landmark.name_ar = normalizeText(dto.nameAr);
    if (dto.nameEng !== undefined) landmark.name_eng = normalizeOptionalText(dto.nameEng);
    if (dto.type !== undefined) landmark.type = normalizeLandmarkType(dto.type);
    if (dto.descriptionAr !== undefined)
      landmark.description_ar = normalizeDescription(dto.descriptionAr);
    if (dto.descriptionEng !== undefined)
      landmark.description_eng = normalizeDescription(dto.descriptionEng);
    if (dto.imageUrl !== undefined) landmark.images = dto.imageUrl?.trim() || null;
    if (dto.sourceId !== undefined) landmark.source_id = dto.sourceId;
    await this.checkRules(landmark, id);

    await this.dataSource.transaction(async (manager) => {
      await this.landmarks.save(landmark, manager);
      await this.verification.markChanged('landmark', id, manager);
      await this.audit.record(
        { entityType: 'landmark', entityId: id, action: 'update', before, after: landmark },
        manager,
      );
    });

    this.logger.log({ msg: 'Landmark updated', landmarkId: id, fields: Object.keys(dto) });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const landmark = await this.findOrFail(id);

    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('landmark', id, manager);
      await this.landmarks.delete(id, manager);
      await this.audit.record(
        { entityType: 'landmark', entityId: id, action: 'delete', before: landmark },
        manager,
      );
    });

    this.logger.log({ msg: 'Landmark deleted', landmarkId: id });
  }

  private async findOrFail(id: number): Promise<Landmark> {
    const landmark = await this.landmarks.findById(id);
    if (!landmark) throw new NotFoundError('Landmark', id);
    return landmark;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.villages.exists(villageId))) throw new NotFoundError('Village', villageId);
  }

  private async checkRules(landmark: Landmark, excludeId?: number): Promise<void> {
    const duplicate = await this.landmarks.findDuplicate(landmark, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Landmark ${duplicate.id} already lists this landmark for the village; update it instead`,
        'LANDMARK_DUPLICATE',
      );
    }
  }
}
