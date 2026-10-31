import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ConflictError,
  NotFoundError,
  parseSort,
  toPaginated,
  ValidationFailedError,
  type PaginationQueryDto,
  type Paginated,
} from '../../common';
import { AuditLogService } from '../audit-log';
import { SourcesService, VerificationService } from '../sources-provenance';
import type { VillageRelation } from '../../village-relations/village-relation.entity';
import type { CreateVillageRelationDto } from './dto/create-village-relation.dto';
import type { UpdateVillageRelationDto } from './dto/update-village-relation.dto';
import type { VerificationSummary, VillageRelationResponse } from './dto/village-relation.response';
import {
  checkDistanceHasSource,
  conflictingPairs,
  pairKey,
  relationWarnings,
  toNumber,
  trimOrNull,
  type Point,
} from './geography-rules';
import { GeographyRepository, RELATION_SORT_FIELDS, type VillageBrief } from './geography.repository';

const toPoint = (v: VillageBrief | undefined): Point | null =>
  v && v.latitude !== null && v.longitude !== null
    ? { latitude: Number(v.latitude), longitude: Number(v.longitude) }
    : null;

/**
 * Nearby villages with distances (ADR-0008).
 *
 * Rules:
 * - a link is "village A is near village B"; it is one fact in either direction, and a village lists the links
 *   from both sides;
 * - a village is never near itself (400), and both villages must exist;
 * - a distance needs a source (decision 8); a description alone may be saved without one;
 * - links with different distances for the same pair are all kept; when they differ by more than 10 %, each is
 *   flagged `conflicting` until a reviewer rejects one (decisions 1, 2 and 5);
 * - suspicious distances (shorter than the straight line, or much longer) are saved and flagged `warnings`
 *   for review, never blocked (decision 4);
 * - every new or changed link goes to the review queue, and every change is written to the audit log, in the
 *   same transaction (ADR-0006).
 */
@Injectable()
export class VillageRelationsService {
  private readonly logger = new Logger(VillageRelationsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly repo: GeographyRepository,
    private readonly sources: SourcesService,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async listForVillage(villageId: number, query: PaginationQueryDto): Promise<Paginated<VillageRelationResponse>> {
    await this.assertVillage(villageId);
    const sort = parseSort(query.sort, RELATION_SORT_FIELDS, [{ field: 'id', direction: 'ASC' }]);
    const [rows, total] = await this.repo.findPage(villageId, query, sort);
    return toPaginated(await this.toResponses(villageId, rows), total, query);
  }

  async get(id: number): Promise<VillageRelationResponse> {
    const relation = await this.findOrFail(id);
    const [response] = await this.toResponses(relation.village_id, [relation]);
    return response;
  }

  async create(villageId: number, dto: CreateVillageRelationDto): Promise<VillageRelationResponse> {
    await this.assertVillage(villageId);
    if (dto.relatedVillageId === villageId) {
      throw new ValidationFailedError([
        { field: 'relatedVillageId', messages: ['A village cannot be near itself'] },
      ]);
    }
    if (!(await this.repo.villageExists(dto.relatedVillageId))) {
      throw new ValidationFailedError([
        { field: 'relatedVillageId', messages: [`Village ${dto.relatedVillageId} does not exist`] },
      ]);
    }
    this.assertDistanceSource(dto.distanceKm, dto.sourceId);
    if (dto.sourceId !== undefined) await this.assertSource(dto.sourceId);

    const relation = this.repo.create({
      village_id: villageId,
      related_village_id: dto.relatedVillageId,
      distance_km: dto.distanceKm === undefined ? null : dto.distanceKm.toFixed(2),
      description: trimOrNull(dto.description),
      source_id: dto.sourceId ?? null,
    });
    await this.assertNotDuplicate(relation);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.repo.save(relation, manager);
      await this.verification.request('village-relation', created.id, manager);
      await this.audit.record(
        { entityType: 'village-relation', entityId: created.id, action: 'create', after: created },
        manager,
      );
      return created;
    });

    this.logger.log({ msg: 'Village relation created', relationId: saved.id, villageId });
    return this.get(saved.id);
  }

  async update(id: number, dto: UpdateVillageRelationDto): Promise<VillageRelationResponse> {
    const relation = await this.findOrFail(id);
    const before = { ...relation };

    if (dto.distanceKm !== undefined) relation.distance_km = dto.distanceKm === null ? null : dto.distanceKm.toFixed(2);
    if (dto.description !== undefined) relation.description = trimOrNull(dto.description);
    if (dto.sourceId !== undefined) {
      if (dto.sourceId !== null) await this.assertSource(dto.sourceId);
      relation.source_id = dto.sourceId;
    }
    this.assertDistanceSource(toNumber(relation.distance_km), relation.source_id);
    await this.assertNotDuplicate(relation, id);

    await this.dataSource.transaction(async (manager) => {
      await this.repo.save(relation, manager);
      await this.verification.markChanged('village-relation', id, manager);
      await this.audit.record(
        { entityType: 'village-relation', entityId: id, action: 'update', before, after: relation },
        manager,
      );
    });

    this.logger.log({ msg: 'Village relation updated', relationId: id, fields: Object.keys(dto) });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const relation = await this.findOrFail(id);
    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('village-relation', id, manager);
      await this.repo.delete(id, manager);
      await this.audit.record(
        { entityType: 'village-relation', entityId: id, action: 'delete', before: relation },
        manager,
      );
    });
    this.logger.log({ msg: 'Village relation deleted', relationId: id });
  }

  /**
   * Builds the responses seen from `contextVillageId`. Conflicts are computed over every link of that village
   * (not just the page), so a page never hides the other side of a disagreement.
   */
  private async toResponses(contextVillageId: number, rows: VillageRelation[]): Promise<VillageRelationResponse[]> {
    if (rows.length === 0) return [];
    const all = await this.repo.findDistances(contextVillageId);
    const villageIds = [...new Set(rows.flatMap((r) => [r.village_id, r.related_village_id]))];
    const [villages, statuses] = await Promise.all([
      this.repo.villagesById(villageIds),
      this.verification.summariesFor(
        'village-relation',
        all.map((r) => r.id),
      ),
    ]);
    const conflicts = conflictingPairs(all, (id) => statuses.get(id)?.status === 'rejected');

    return rows.map((r) => {
      const otherId = r.village_id === contextVillageId ? r.related_village_id : r.village_id;
      const other = villages.get(otherId);
      const distanceKm = toNumber(r.distance_km);
      const verification: VerificationSummary | null = statuses.get(r.id) ?? null;
      return {
        id: r.id,
        villageId: r.village_id,
        relatedVillageId: r.related_village_id,
        nearbyVillage: other
          ? { id: other.id, currentName: other.current_name, englishName: other.english_name }
          : null,
        distanceKm,
        description: r.description,
        sourceId: r.source_id,
        conflicting: distanceKm !== null && verification?.status !== 'rejected' && conflicts.has(pairKey(r.village_id, r.related_village_id)),
        warnings: relationWarnings({
          villageId: r.village_id,
          relatedVillageId: r.related_village_id,
          distanceKm,
          from: toPoint(villages.get(r.village_id)),
          to: toPoint(villages.get(r.related_village_id)),
        }),
        verification,
      };
    });
  }

  private async findOrFail(id: number): Promise<VillageRelation> {
    const relation = await this.repo.findById(id);
    if (!relation) throw new NotFoundError('Village relation', id);
    return relation;
  }

  private async assertVillage(villageId: number): Promise<void> {
    if (!(await this.repo.villageExists(villageId))) throw new NotFoundError('Village', villageId);
  }

  /** A body that points to a missing source is a bad payload (400), not a missing URL (404). */
  private async assertSource(sourceId: number): Promise<void> {
    try {
      await this.sources.assertExists(sourceId);
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw new ValidationFailedError([{ field: 'sourceId', messages: [`Source ${sourceId} does not exist`] }]);
      }
      throw error;
    }
  }

  private assertDistanceSource(distanceKm: number | null | undefined, sourceId: number | null | undefined): void {
    const problem = checkDistanceHasSource(distanceKm, sourceId);
    if (problem) throw new ValidationFailedError([problem]);
  }

  private async assertNotDuplicate(relation: VillageRelation, excludeId?: number): Promise<void> {
    const duplicate = await this.repo.findDuplicate(relation, excludeId);
    if (duplicate) {
      throw new ConflictError(
        `Relation ${duplicate.id} already links these villages with the same distance and source; update it instead`,
        'RELATION_DUPLICATE',
      );
    }
  }
}
