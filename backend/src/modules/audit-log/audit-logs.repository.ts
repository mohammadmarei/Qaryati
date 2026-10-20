import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../common';
import type { AuditLogSortField } from './dto/list-audit-logs-query.dto';
import { AuditLog } from './entities/audit-log.entity';

const SORT_COLUMNS: Record<AuditLogSortField, string> = {
  createdAt: 'a.created_at',
  id: 'a.id',
};

export interface AuditLogFilter {
  entityType?: string;
  entityId?: number;
  userId?: number;
  action?: string;
  from?: Date;
  to?: Date;
}

/**
 * Data access for `audit_logs`. There is deliberately no update or delete:
 * the log is append-only.
 */
@Injectable()
export class AuditLogsRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(AuditLog);
  }

  /** Inserts one entry, inside the caller's transaction when a manager is given. */
  insert(fields: Omit<AuditLog, 'id' | 'created_at'>, manager?: EntityManager): Promise<AuditLog> {
    const repo = this.repo(manager);
    return repo.save(repo.create(fields));
  }

  findById(id: number): Promise<AuditLog | null> {
    return this.repo().findOneBy({ id });
  }

  findPage(filter: AuditLogFilter, page: PageRequest, sort: SortField<AuditLogSortField>[]): Promise<[AuditLog[], number]> {
    const qb = this.repo().createQueryBuilder('a');

    if (filter.entityType) qb.andWhere('a.entity_type = :entityType', { entityType: filter.entityType });
    if (filter.entityId) qb.andWhere('a.entity_id = :entityId', { entityId: filter.entityId });
    if (filter.userId) qb.andWhere('a.users_id = :userId', { userId: filter.userId });
    if (filter.action) qb.andWhere('a.action = :action', { action: filter.action });
    if (filter.from) qb.andWhere('a.created_at >= :from', { from: filter.from });
    if (filter.to) qb.andWhere('a.created_at <= :to', { to: filter.to });

    sort.forEach((s, i) => (i === 0 ? qb.orderBy(SORT_COLUMNS[s.field], s.direction) : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction)));
    // Entries written in the same second keep their insertion order.
    if (!sort.some((s) => s.field === 'id')) qb.addOrderBy('a.id', sort[0]?.direction ?? 'DESC');

    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }
}
