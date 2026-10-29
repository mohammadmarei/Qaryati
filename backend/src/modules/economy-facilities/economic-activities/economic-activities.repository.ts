import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { escapeLike } from '../economy-rules';
import { EconomicActivity } from '../entities/economic-activity.entity';
import type { EconomicActivitySortField } from './dto/list-economic-activities-query.dto';

const SORT_COLUMNS: Record<EconomicActivitySortField, string> = {
  nameAr: 'a.name_ar',
  createdAt: 'a.created_at',
};

export interface EconomicActivityFilter {
  q?: string;
  sourceId?: number;
}

/**
 * Data access for `economic_activities`. Every write accepts an optional
 * EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class EconomicActivitiesRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(EconomicActivity);
  }

  findById(id: number, manager?: EntityManager): Promise<EconomicActivity | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findPage(
    villageId: number,
    filter: EconomicActivityFilter,
    page: PageRequest,
    sort: SortField<EconomicActivitySortField>[],
  ): Promise<[EconomicActivity[], number]> {
    const qb = this.repo()
      .createQueryBuilder('a')
      .where('a.village_id = :villageId', { villageId });

    if (filter.q !== undefined && filter.q.trim() !== '') {
      qb.andWhere('(a.name_ar LIKE :q OR a.name_eng LIKE :q)', {
        q: `%${escapeLike(filter.q.trim())}%`,
      });
    }
    if (filter.sourceId !== undefined)
      qb.andWhere('a.source_id = :sourceId', { sourceId: filter.sourceId });

    sort.forEach((s, i) =>
      i === 0
        ? qb.orderBy(SORT_COLUMNS[s.field], s.direction)
        : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction),
    );
    // A unique tie-breaker keeps pages stable when sort values repeat.
    qb.addOrderBy('a.id', 'ASC');

    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /**
   * Another activity of the same village with the same Arabic name. The column's
   * case- and accent-insensitive collation (utf8mb4_0900_ai_ci) makes `أ`/`ا` and
   * diacritics compare equal, so no extra normalisation is needed here.
   */
  findDuplicate(
    villageId: number,
    nameAr: string,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<EconomicActivity | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('a')
      .where('a.village_id = :villageId', { villageId })
      .andWhere('a.name_ar = :nameAr', { nameAr });
    if (excludeId !== undefined) qb.andWhere('a.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  create(fields: Partial<EconomicActivity>): EconomicActivity {
    return this.repo().create(fields);
  }

  save(activity: EconomicActivity, manager?: EntityManager): Promise<EconomicActivity> {
    return this.repo(manager).save(activity);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
