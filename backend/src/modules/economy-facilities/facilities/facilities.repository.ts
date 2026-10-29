import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { escapeLike } from '../economy-rules';
import { Facility } from '../entities/facility.entity';
import type { FacilitySortField } from './dto/list-facilities-query.dto';

const SORT_COLUMNS: Record<FacilitySortField, string> = {
  nameAr: 'f.name_ar',
  type: 'f.type',
  createdAt: 'f.created_at',
};

export interface FacilityFilter {
  q?: string;
  type?: string;
  sourceId?: number;
}

/**
 * Data access for `facilities`. Every write accepts an optional
 * EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class FacilitiesRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(Facility);
  }

  findById(id: number, manager?: EntityManager): Promise<Facility | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findPage(
    villageId: number,
    filter: FacilityFilter,
    page: PageRequest,
    sort: SortField<FacilitySortField>[],
  ): Promise<[Facility[], number]> {
    const qb = this.repo()
      .createQueryBuilder('f')
      .where('f.village_id = :villageId', { villageId });

    if (filter.q !== undefined && filter.q.trim() !== '') {
      qb.andWhere('(f.name_ar LIKE :q OR f.name_eng LIKE :q)', {
        q: `%${escapeLike(filter.q.trim())}%`,
      });
    }
    if (filter.type !== undefined) qb.andWhere('f.type = :type', { type: filter.type });
    if (filter.sourceId !== undefined)
      qb.andWhere('f.source_id = :sourceId', { sourceId: filter.sourceId });

    sort.forEach((s, i) =>
      i === 0
        ? qb.orderBy(SORT_COLUMNS[s.field], s.direction)
        : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction),
    );
    // A unique tie-breaker keeps pages stable when sort values repeat.
    qb.addOrderBy('f.id', 'ASC');

    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /**
   * Another record with the same village, Arabic name, type and source.
   * `<=>` is MySQL's NULL-safe equality, so "no type" matches "no type". Names compare with the
   * column's case- and accent-insensitive collation, so `أ`/`ا` and diacritics compare equal.
   */
  findDuplicate(
    fields: Pick<Facility, 'village_id' | 'name_ar' | 'type' | 'source_id'>,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<Facility | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('f')
      .where('f.village_id = :villageId', { villageId: fields.village_id })
      .andWhere('f.name_ar = :nameAr', { nameAr: fields.name_ar })
      .andWhere('f.type <=> :type', { type: fields.type })
      .andWhere('f.source_id <=> :sourceId', { sourceId: fields.source_id });
    if (excludeId !== undefined) qb.andWhere('f.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  /**
   * Ids of the village's facilities whose sources disagree on the count: same name and type,
   * more than one distinct count. Raw SQL (ADR-0003): GROUP BY ... HAVING COUNT(DISTINCT ...) states
   * the rule directly and runs in one query over the village's rows.
   */
  async findConflictingIds(villageId: number): Promise<Set<number>> {
    const rows: { id: number | string }[] = await this.dataSource.manager.query(
      `SELECT f.id
         FROM facilities f
         JOIN (SELECT name_ar, COALESCE(type, '') AS facility_type
                 FROM facilities
                WHERE village_id = ? AND count IS NOT NULL
                GROUP BY name_ar, COALESCE(type, '')
               HAVING COUNT(DISTINCT count) > 1) c
           ON f.name_ar = c.name_ar AND COALESCE(f.type, '') = c.facility_type
        WHERE f.village_id = ? AND f.count IS NOT NULL`,
      [villageId, villageId],
    );
    return new Set(rows.map((r) => Number(r.id)));
  }

  create(fields: Partial<Facility>): Facility {
    return this.repo().create(fields);
  }

  save(facility: Facility, manager?: EntityManager): Promise<Facility> {
    return this.repo(manager).save(facility);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
