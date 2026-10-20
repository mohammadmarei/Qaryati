import { Injectable, Logger } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AuditLogService } from '../../audit-log';
import { BusinessRuleError, ForbiddenError, NotFoundError, parseSort, toPaginated, type Paginated } from '../../../common';
import type { Verification } from '../entities/verification.entity';
import type { AuthenticatedUser } from '../permissions/authenticated-user';
import { can, type ContentResource } from '../permissions/permission-policy';
import type { DecideVerificationDto } from './dto/decide-verification.dto';
import { VERIFICATION_SORT_FIELDS, type ListVerificationsQueryDto } from './dto/list-verifications-query.dto';
import {
  toVerificationResponse,
  toVerificationSummary,
  type VerificationResponse,
  type VerificationSummary,
} from './dto/verification.response';
import { VerificationsRepository } from './verifications.repository';

/**
 * Review workflow for any kind of village data (ADR-0004).
 *
 * Content modules call `request`, `markChanged` and `remove` inside their own
 * transactions, for records they have already checked exist; this module
 * never looks up records in other modules' tables. Reviewers decide through
 * the HTTP API; each decision is written to the audit log of the record it
 * is about (action `verify` or `reject`).
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly verifications: VerificationsRepository,
    private readonly audit: AuditLogService,
  ) {}

  /** Puts a record in the review queue. Re-opens it if it was already decided. */
  async request(entityType: ContentResource, entityId: number, manager?: EntityManager): Promise<Verification> {
    const existing = await this.verifications.findFor(entityType, entityId, manager);
    if (existing?.status === 'pending') return existing;

    const record = existing ?? this.verifications.create({ entity_type: entityType, entity_id: entityId }, manager);
    record.status = 'pending';
    record.notes = null;
    record.verified_by = null;
    record.verified_at = null;
    return this.verifications.save(record, manager);
  }

  /**
   * Call after a record's content changes. A verified or rejected record goes
   * back to `pending`, so changed data is never presented as verified.
   */
  async markChanged(entityType: ContentResource, entityId: number, manager?: EntityManager): Promise<Verification> {
    const existing = await this.verifications.findFor(entityType, entityId, manager);
    if (existing && existing.status !== 'pending') {
      this.logger.log({ msg: 'Verification reset after change', entityType, entityId, previousStatus: existing.status });
    }
    return this.request(entityType, entityId, manager);
  }

  /** Call when a record is deleted, in the same transaction. */
  remove(entityType: ContentResource, entityId: number, manager?: EntityManager): Promise<void> {
    return this.verifications.deleteFor(entityType, entityId, manager);
  }

  /** Current status of several records of one type, keyed by record id. */
  async summariesFor(entityType: ContentResource, entityIds: number[]): Promise<Map<number, VerificationSummary>> {
    const rows = await this.verifications.findManyFor(entityType, entityIds);
    return new Map(rows.map((v) => [v.entity_id, toVerificationSummary(v)]));
  }

  async summaryFor(entityType: ContentResource, entityId: number): Promise<VerificationSummary | null> {
    return (await this.summariesFor(entityType, [entityId])).get(entityId) ?? null;
  }

  async list(query: ListVerificationsQueryDto): Promise<Paginated<VerificationResponse>> {
    const sort = parseSort(query.sort, VERIFICATION_SORT_FIELDS, [{ field: 'id', direction: 'DESC' }]);
    const [rows, total] = await this.verifications.findPage(
      { status: query.status, entityType: query.entityType, entityId: query.entityId },
      query,
      sort,
    );
    return toPaginated(rows.map(toVerificationResponse), total, query);
  }

  async get(id: number): Promise<VerificationResponse> {
    return toVerificationResponse(await this.findOrFail(id));
  }

  /** A reviewer marks a pending record as verified or rejected. */
  async decide(id: number, dto: DecideVerificationDto, user: AuthenticatedUser): Promise<VerificationResponse> {
    const record = await this.findOrFail(id);

    // The guard checked the generic "verify" permission; this applies the rule for this kind of data.
    if (!can(user.roles, record.entity_type as ContentResource, 'verify')) {
      throw new ForbiddenError(`Your role does not allow verify on ${record.entity_type}`);
    }
    if (record.status !== 'pending') {
      throw new BusinessRuleError(
        `Verification ${id} is already ${record.status}; only pending records can be decided`,
        'VERIFICATION_NOT_PENDING',
      );
    }

    const before = { status: record.status, notes: record.notes };
    record.status = dto.status;
    record.notes = dto.notes ?? null;
    record.verified_by = user.id;
    record.verified_at = new Date();

    // The decision and its audit entry are committed together.
    const saved = await this.dataSource.transaction(async (manager) => {
      const result = await this.verifications.save(record, manager);
      await this.audit.record(
        {
          entityType: record.entity_type,
          entityId: record.entity_id,
          action: dto.status === 'verified' ? 'verify' : 'reject',
          before,
          after: { status: record.status, notes: record.notes },
          userId: user.id,
        },
        manager,
      );
      return result;
    });

    this.logger.log({ msg: 'Verification decided', verificationId: id, status: dto.status, entityType: record.entity_type, entityId: record.entity_id });
    return toVerificationResponse(saved);
  }

  private async findOrFail(id: number): Promise<Verification> {
    const record = await this.verifications.findById(id);
    if (!record) throw new NotFoundError('Verification', id);
    return record;
  }
}
