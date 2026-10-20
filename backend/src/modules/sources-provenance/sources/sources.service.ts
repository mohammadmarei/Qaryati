import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditLogService } from '../../audit-log';
import { ConflictError, NotFoundError, parseSort, toPaginated, ValidationFailedError, type Paginated } from '../../../common';
import type { Source } from '../entities/source.entity';
import { VerificationService } from '../verification/verification.service';
import type { CreateSourceDto } from './dto/create-source.dto';
import { SOURCE_SORT_FIELDS, type ListSourcesQueryDto } from './dto/list-sources-query.dto';
import { toSourceResponse, type SourceResponse, type SourceUsageResponse } from './dto/source.response';
import type { UpdateSourceDto } from './dto/update-source.dto';
import { SourcesRepository } from './sources.repository';

/** API field → column. Only the fields listed here can be written. */
const COLUMNS = {
  title: 'title',
  type: 'source_type',
  author: 'author',
  organization: 'organization',
  url: 'url',
  reference: 'reference',
  publicationDate: 'publication_date',
  accessedAt: 'accessed_at',
  notesAr: 'notes_ar',
  notesEn: 'notes_eng',
} as const satisfies Record<string, keyof Source>;

/**
 * Sources and references that village data cites (ADR-0004).
 *
 * Rules:
 * - a source names who produced it: an author, an organization, or both;
 * - the same work is not registered twice (title + date + author/organization);
 * - every new or changed source goes to the review queue;
 * - a source that is still cited cannot be deleted;
 * - every create, update and delete is written to the audit log in the same transaction.
 */
@Injectable()
export class SourcesService {
  private readonly logger = new Logger(SourcesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly sources: SourcesRepository,
    private readonly verification: VerificationService,
    private readonly audit: AuditLogService,
  ) {}

  async list(query: ListSourcesQueryDto): Promise<Paginated<SourceResponse>> {
    const sort = parseSort(query.sort, SOURCE_SORT_FIELDS, [{ field: 'title', direction: 'ASC' }]);
    const [rows, total] = await this.sources.findPage({ q: query.q, type: query.type }, query, sort);
    const statuses = await this.verification.summariesFor(
      'source',
      rows.map((s) => s.id),
    );
    return toPaginated(
      rows.map((s) => toSourceResponse(s, statuses.get(s.id) ?? null)),
      total,
      query,
    );
  }

  async get(id: number): Promise<SourceResponse> {
    const source = await this.findOrFail(id);
    return toSourceResponse(source, await this.verification.summaryFor('source', id));
  }

  /** Used by other modules before they link a record to a source. */
  async assertExists(id: number): Promise<void> {
    await this.findOrFail(id);
  }

  async usage(id: number): Promise<SourceUsageResponse> {
    await this.findOrFail(id);
    const usedBy = await this.sources.countReferences(id);
    return { sourceId: id, total: Object.values(usedBy).reduce((a, b) => a + b, 0), usedBy };
  }

  async create(dto: CreateSourceDto): Promise<SourceResponse> {
    const source = this.sources.create({});
    applyChanges(source, dto);
    await this.checkRules(source);

    const saved = await this.dataSource.transaction(async (manager) => {
      const created = await this.sources.save(source, manager);
      await this.verification.request('source', created.id, manager);
      await this.audit.record({ entityType: 'source', entityId: created.id, action: 'create', after: created }, manager);
      return created;
    });

    this.logger.log({ msg: 'Source created', sourceId: saved.id });
    return this.get(saved.id);
  }

  async update(id: number, dto: UpdateSourceDto): Promise<SourceResponse> {
    const source = await this.findOrFail(id);
    const before = { ...source };
    applyChanges(source, dto);
    await this.checkRules(source, id);

    await this.dataSource.transaction(async (manager) => {
      await this.sources.save(source, manager);
      await this.verification.markChanged('source', id, manager);
      await this.audit.record({ entityType: 'source', entityId: id, action: 'update', before, after: source }, manager);
    });

    this.logger.log({ msg: 'Source updated', sourceId: id, fields: Object.keys(dto) });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const source = await this.findOrFail(id);

    await this.dataSource.transaction(async (manager) => {
      const usedBy = await this.sources.countReferences(id, manager);
      const inUse = Object.entries(usedBy).filter(([, n]) => n > 0);
      if (inUse.length > 0) {
        const total = inUse.reduce((sum, [, n]) => sum + n, 0);
        throw new ConflictError(
          `Source ${id} is cited by ${total} record(s); remove or re-link them before deleting the source`,
          'SOURCE_IN_USE',
          inUse.map(([resource, n]) => ({ field: resource, messages: [`${n} record(s) cite this source`] })),
        );
      }
      await this.verification.remove('source', id, manager);
      await this.sources.delete(id, manager);
      await this.audit.record({ entityType: 'source', entityId: id, action: 'delete', before: source }, manager);
    });

    this.logger.log({ msg: 'Source deleted', sourceId: id });
  }

  private async findOrFail(id: number): Promise<Source> {
    const source = await this.sources.findById(id);
    if (!source) throw new NotFoundError('Source', id);
    return source;
  }

  private async checkRules(source: Source, excludeId?: number): Promise<void> {
    if (!source.author && !source.organization) {
      const messages = ['Provide an author, an organization, or both'];
      throw new ValidationFailedError([
        { field: 'author', messages },
        { field: 'organization', messages },
      ]);
    }

    const duplicate = await this.sources.findDuplicate(source, excludeId);
    if (duplicate) {
      throw new ConflictError(`The same source is already registered as source ${duplicate.id}`, 'SOURCE_DUPLICATE');
    }
  }
}

/** Copies only the fields present in the DTO; `null` clears an optional field. */
function applyChanges(source: Source, dto: CreateSourceDto | UpdateSourceDto): void {
  for (const [field, column] of Object.entries(COLUMNS) as [keyof typeof COLUMNS, (typeof COLUMNS)[keyof typeof COLUMNS]][]) {
    const value = dto[field];
    if (value === undefined) continue;
    const trimmed = typeof value === 'string' ? value.trim() : value;
    (source as unknown as Record<string, unknown>)[column] = column === 'accessed_at' && typeof trimmed === 'string' ? new Date(trimmed) : trimmed;
  }
}
