import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { NotFoundError, parseSort, toPaginated, ValidationFailedError, type Paginated } from '../../common';
import { RequestContext } from '../../core/context/request-context';
import type { AuditAction } from './audit-actions';
import { AuditLogsRepository } from './audit-logs.repository';
import { diff, snapshot } from './audit-snapshot';
import { toAuditLogResponse, type AuditLogResponse } from './dto/audit-log.response';
import { AUDIT_LOG_SORT_FIELDS, type ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto';
import type { AuditLog } from './entities/audit-log.entity';

export interface AuditChange {
  /** Resource name as used in the permission policy, e.g. `source`. */
  entityType: string;
  entityId: number;
  action: AuditAction;
  /** The record before the change (`update`, `delete`, `verify`, `reject`). */
  before?: object | null;
  /** The record after the change (`create`, `update`, `verify`, `reject`). */
  after?: object | null;
  /** Defaults to the signed-in user of the current request. */
  userId?: number | null;
}

/**
 * Append-only history of important changes (ADR-0006).
 *
 * Modules call `record(...)` **inside the transaction that makes the change**,
 * passing its EntityManager, so the change and its audit entry are committed
 * or rolled back together (architecture rule 5).
 */
@Injectable()
export class AuditLogService {
  constructor(private readonly logs: AuditLogsRepository) {}

  /**
   * Writes one entry. For `update`, only the fields that changed are stored;
   * an update that changed nothing writes no entry and returns `null`.
   */
  async record(change: AuditChange, manager?: EntityManager): Promise<AuditLog | null> {
    let oldValue: Record<string, unknown> | null = null;
    let newValue: Record<string, unknown> | null = null;

    if (change.before && change.after) {
      const changed = diff(change.before, change.after);
      if (Object.keys(changed.new).length === 0) return null;
      oldValue = changed.old;
      newValue = changed.new;
    } else {
      oldValue = change.before ? snapshot(change.before) : null;
      newValue = change.after ? snapshot(change.after) : null;
    }

    return this.logs.insert(
      {
        users_id: change.userId !== undefined ? change.userId : currentUserId(),
        entity_type: change.entityType,
        entity_id: change.entityId,
        action: change.action,
        old_value: oldValue,
        new_value: newValue,
      },
      manager,
    );
  }

  async list(query: ListAuditLogsQueryDto): Promise<Paginated<AuditLogResponse>> {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw new ValidationFailedError([{ field: 'from', messages: ['from must be before or equal to to'] }]);
    }

    const sort = parseSort(query.sort, AUDIT_LOG_SORT_FIELDS, [{ field: 'createdAt', direction: 'DESC' }]);
    const [rows, total] = await this.logs.findPage(
      { entityType: query.entityType, entityId: query.entityId, userId: query.userId, action: query.action, from, to },
      query,
      sort,
    );
    return toPaginated(rows.map(toAuditLogResponse), total, query);
  }

  async get(id: number): Promise<AuditLogResponse> {
    const entry = await this.logs.findById(id);
    if (!entry) throw new NotFoundError('Audit log entry', id);
    return toAuditLogResponse(entry);
  }
}

/** The user id the auth guard stored for this request, if any. */
function currentUserId(): number | null {
  const id = Number(RequestContext.userId);
  return Number.isInteger(id) && id > 0 ? id : null;
}
