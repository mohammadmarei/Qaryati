import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager, type FindOptionsWhere } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { Verification } from '../entities/verification.entity';
import type { VerificationSortField } from './dto/list-verifications-query.dto';

const SORT_COLUMNS: Record<VerificationSortField, keyof Verification> = {
  id: 'id',
  verifiedAt: 'verified_at',
};

export interface VerificationFilter {
  status?: string;
  entityType?: string;
  entityId?: number;
}

/**
 * Data access for the `verification` table. Every method accepts an optional
 * EntityManager so callers can run it inside their own transaction.
 */
@Injectable()
export class VerificationsRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(Verification);
  }

  findById(id: number, manager?: EntityManager): Promise<Verification | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findFor(entityType: string, entityId: number, manager?: EntityManager): Promise<Verification | null> {
    return this.repo(manager).findOneBy({ entity_type: entityType, entity_id: entityId });
  }

  findManyFor(entityType: string, entityIds: number[]): Promise<Verification[]> {
    if (entityIds.length === 0) return Promise.resolve([]);
    return this.repo().findBy({ entity_type: entityType, entity_id: In(entityIds) });
  }

  findPage(filter: VerificationFilter, page: PageRequest, sort: SortField<VerificationSortField>[]): Promise<[Verification[], number]> {
    const where: FindOptionsWhere<Verification> = {};
    if (filter.status) where.status = filter.status;
    if (filter.entityType) where.entity_type = filter.entityType;
    if (filter.entityId) where.entity_id = filter.entityId;

    const order = Object.fromEntries(sort.map((s) => [SORT_COLUMNS[s.field], s.direction]));
    return this.repo().findAndCount({ where, order: { ...order, id: order.id ?? 'DESC' }, ...toSkipTake(page) });
  }

  save(verification: Verification, manager?: EntityManager): Promise<Verification> {
    return this.repo(manager).save(verification);
  }

  create(fields: Partial<Verification>, manager?: EntityManager): Verification {
    return this.repo(manager).create(fields);
  }

  async deleteFor(entityType: string, entityId: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ entity_type: entityType, entity_id: entityId });
  }
}
