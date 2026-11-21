import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError, type ErrorDetail } from '../../../common';
import type { VillageName } from '../../../village-names/village-name.entity';
import { AuditLogService } from '../../audit-log';
import { SourcesService, VerificationService } from '../../sources-provenance';
import { VillageSearchIndex } from '../search/village-search-index';
import { VillageRepository } from '../village.repository';
import { normalizeLongText, normalizeOptionalText, normalizeText } from '../village-rules';
import type { CreateVillageNameDto } from './dto/create-village-name.dto';
import type { UpdateVillageNameDto } from './dto/update-village-name.dto';
import { checkPreferredIsCurrent, checkSourceForType } from './village-name-rules';
import { VillageNamesRepository } from './village-names.repository';

/**
 * Names of a village: the current name, alternative spellings, transliterations, former and historical
 * names, each with its documented meaning and source (course spec, section 1).
 *
 * Rules:
 * - one preferred name per village, and it is a `current` name; making a name preferred takes the flag
 *   from the previous one in the same transaction (the database also enforces "at most one");
 * - former and historical names cite a source; the same Arabic name of the same type is stored once (409);
 * - the preferred name cannot be deleted: make another name preferred first (409);
 * - every change goes to the review queue and the audit log in the same transaction (ADR-0006), and the
 *   village's search text is rebuilt afterwards, so a new name is searchable at once (ADR-0011).
 */
@Injectable()
export class VillageNamesService {
  private readonly logger = new Logger(VillageNamesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly names: VillageNamesRepository,
    private readonly villages: VillageRepository,
    private readonly sources: SourcesService,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
    private readonly searchIndex: VillageSearchIndex,
  ) {}

  async get(id: number): Promise<VillageName> {
    const name = await this.names.findById(id);
    if (!name) throw new NotFoundError('Village name', id);
    return name;
  }

  async create(villageId: number, dto: CreateVillageNameDto): Promise<VillageName> {
    if (!(await this.villages.exists(villageId))) throw new NotFoundException(`Village with ID ${villageId} was not found`);
    if (dto.sourceId !== undefined) await this.assertSource(dto.sourceId);

    const name = this.names.create({
      village_id: villageId,
      ar_name: normalizeText(dto.arName),
      eng_name: normalizeOptionalText(dto.engName),
      name_type: dto.nameType,
      is_preferred: dto.isPreferred ?? false,
      meaning: normalizeLongText(dto.meaning),
      source_id: dto.sourceId ?? null,
    });
    await this.checkRules(name);

    const saved = await this.dataSource.transaction(async (manager) => {
      if (name.is_preferred) await this.takePreferredFromOthers(villageId, undefined, manager);
      const created = await this.names.save(name, manager);
      await this.verification.request('village-name', created.id, manager);
      await this.audit.record({ entityType: 'village-name', entityId: created.id, action: 'create', after: created }, manager);
      return created;
    });

    await this.searchIndex.refresh(villageId);
    this.logger.log({ msg: 'Village name created', villageNameId: saved.id, villageId });
    return this.get(saved.id);
  }

  async update(id: number, dto: UpdateVillageNameDto): Promise<VillageName> {
    const name = await this.get(id);
    const before = { ...name };

    if (dto.sourceId !== undefined && dto.sourceId !== null) await this.assertSource(dto.sourceId);
    if (dto.arName !== undefined) name.ar_name = normalizeText(dto.arName);
    if (dto.engName !== undefined) name.eng_name = normalizeOptionalText(dto.engName);
    if (dto.nameType !== undefined) name.name_type = dto.nameType;
    if (dto.isPreferred !== undefined) name.is_preferred = dto.isPreferred;
    if (dto.meaning !== undefined) name.meaning = normalizeLongText(dto.meaning);
    if (dto.sourceId !== undefined) name.source_id = dto.sourceId;
    if (before.is_preferred && !name.is_preferred) {
      throw new ConflictError('The preferred name stays preferred until another name of the village is made preferred', 'NAME_IS_PREFERRED');
    }
    await this.checkRules(name, id);

    await this.dataSource.transaction(async (manager) => {
      if (name.is_preferred && !before.is_preferred) await this.takePreferredFromOthers(name.village_id, id, manager);
      await this.names.save(name, manager);
      await this.verification.markChanged('village-name', id, manager);
      await this.audit.record({ entityType: 'village-name', entityId: id, action: 'update', before, after: name }, manager);
    });

    await this.searchIndex.refresh(name.village_id);
    this.logger.log({ msg: 'Village name updated', villageNameId: id, fields: Object.keys(dto) });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const name = await this.get(id);
    if (name.is_preferred) {
      throw new ConflictError('The preferred name cannot be deleted; make another name preferred first', 'NAME_IS_PREFERRED');
    }

    await this.dataSource.transaction(async (manager) => {
      await this.verification.remove('village-name', id, manager);
      await this.names.delete(id, manager);
      await this.audit.record({ entityType: 'village-name', entityId: id, action: 'delete', before: name }, manager);
    });

    await this.searchIndex.refresh(name.village_id);
    this.logger.log({ msg: 'Village name deleted', villageNameId: id });
  }

  /** The previous preferred name loses the flag; the change is audited like any other. */
  private async takePreferredFromOthers(villageId: number, exceptId: number | undefined, manager: EntityManager) {
    for (const otherId of await this.names.preferredIds(villageId, exceptId, manager)) {
      await this.names.setPreferred(otherId, false, manager);
      await this.audit.record(
        { entityType: 'village-name', entityId: otherId, action: 'update', before: { is_preferred: true }, after: { is_preferred: false } },
        manager,
      );
    }
  }

  private async checkRules(name: VillageName, excludeId?: number): Promise<void> {
    const problems = [checkPreferredIsCurrent(name.is_preferred, name.name_type), checkSourceForType(name.name_type, name.source_id)].filter(
      (p): p is ErrorDetail => p !== null,
    );
    if (problems.length > 0) throw new ValidationFailedError(problems);

    const duplicate = await this.names.findDuplicate(name, excludeId);
    if (duplicate) {
      throw new ConflictError(`Village name ${duplicate.id} already lists this name and type for the village; update it instead`, 'VILLAGE_NAME_DUPLICATE');
    }
  }

  /** A body that points to a missing source is a bad payload (400 on the field), not a missing URL (404). */
  private async assertSource(sourceId: number): Promise<void> {
    try {
      await this.sources.assertExists(sourceId);
    } catch (error) {
      if (error instanceof NotFoundError) throw new ValidationFailedError([{ field: 'sourceId', messages: [`Source ${sourceId} does not exist`] }]);
      throw error;
    }
  }
}
