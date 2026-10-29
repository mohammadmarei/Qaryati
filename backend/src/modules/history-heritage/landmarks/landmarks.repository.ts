import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { Landmark } from '../entities/landmark.entity';
import { escapeLike } from '../heritage-rules';
import type { LandmarkSortField } from './dto/list-landmarks-query.dto';

const SORT_COLUMNS: Record<LandmarkSortField, string> = {
  nameAr: 'lm.name_ar',
  type: 'lm.type',
  createdAt: 'lm.created_at',
};

export interface LandmarkFilter {
  q?: string;
  type?: string;
  sourceId?: number;
}

/**
 * Data access for `landmarks`. Every write accepts an optional
 * EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class LandmarksRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(Landmark);
  }

  findById(id: number, manager?: EntityManager): Promise<Landmark | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findPage(
    villageId: number,
    filter: LandmarkFilter,
    page: PageRequest,
    sort: SortField<LandmarkSortField>[],
  ): Promise<[Landmark[], number]> {
    const qb = this.repo()
      .createQueryBuilder('lm')
      .where('lm.village_id = :villageId', { villageId });

    if (filter.q !== undefined && filter.q.trim() !== '') {
      qb.andWhere('(lm.name_ar LIKE :q OR lm.name_eng LIKE :q)', {
        q: `%${escapeLike(filter.q.trim())}%`,
      });
    }
    if (filter.type !== undefined) qb.andWhere('lm.type = :type', { type: filter.type });
    if (filter.sourceId !== undefined)
      qb.andWhere('lm.source_id = :sourceId', { sourceId: filter.sourceId });

    sort.forEach((s, i) =>
      i === 0
        ? qb.orderBy(SORT_COLUMNS[s.field], s.direction)
        : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction),
    );
    // A unique tie-breaker keeps pages stable when sort values repeat.
    qb.addOrderBy('lm.id', 'ASC');

    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /**
   * Another landmark of the same village with the same Arabic name and type.
   * `<=>` is MySQL's NULL-safe equality, so "no type" matches "no type". A landmark is a place,
   * not a figure, so a second source does not make a second record: cite it on the existing one.
   */
  findDuplicate(
    fields: Pick<Landmark, 'village_id' | 'name_ar' | 'type'>,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<Landmark | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('lm')
      .where('lm.village_id = :villageId', { villageId: fields.village_id })
      .andWhere('lm.name_ar = :nameAr', { nameAr: fields.name_ar })
      .andWhere('lm.type <=> :type', { type: fields.type });
    if (excludeId !== undefined) qb.andWhere('lm.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  create(fields: Partial<Landmark>): Landmark {
    return this.repo().create(fields);
  }

  save(landmark: Landmark, manager?: EntityManager): Promise<Landmark> {
    return this.repo(manager).save(landmark);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
