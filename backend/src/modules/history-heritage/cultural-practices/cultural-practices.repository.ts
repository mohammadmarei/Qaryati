import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { CulturalPractice } from '../entities/cultural-practice.entity';
import { escapeLike } from '../heritage-rules';
import type { CulturalPracticeSortField } from './dto/list-cultural-practices-query.dto';

const SORT_COLUMNS: Record<CulturalPracticeSortField, string> = {
  category: 'cp.category',
  nameAr: 'cp.name_ar',
  createdAt: 'cp.created_at',
};

/** Data access for `cultural_practices`. Every write accepts an EntityManager so it can join a transaction. */
@Injectable()
export class CulturalPracticesRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(CulturalPractice);
  }

  findById(id: number, manager?: EntityManager): Promise<CulturalPractice | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findPage(
    villageId: number,
    filter: { q?: string; category?: string },
    page: PageRequest,
    sort: SortField<CulturalPracticeSortField>[],
  ): Promise<[CulturalPractice[], number]> {
    const qb = this.repo().createQueryBuilder('cp').where('cp.village_id = :villageId', { villageId });
    if (filter.q !== undefined && filter.q.trim() !== '') {
      qb.andWhere('(cp.name_ar LIKE :q OR cp.name_eng LIKE :q)', { q: `%${escapeLike(filter.q.trim())}%` });
    }
    if (filter.category !== undefined) qb.andWhere('cp.category = :category', { category: filter.category });
    sort.forEach((s, i) => (i === 0 ? qb.orderBy(SORT_COLUMNS[s.field], s.direction) : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction)));
    // A unique tie-breaker keeps pages stable when sort values repeat.
    qb.addOrderBy('cp.id', 'ASC');
    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /** The same practice (village, category and Arabic name) already stored. */
  findDuplicate(
    fields: Pick<CulturalPractice, 'village_id' | 'category' | 'name_ar'>,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<CulturalPractice | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('cp')
      .where('cp.village_id = :villageId', { villageId: fields.village_id })
      .andWhere('cp.category = :category', { category: fields.category })
      .andWhere('cp.name_ar = :nameAr', { nameAr: fields.name_ar });
    if (excludeId !== undefined) qb.andWhere('cp.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  create(fields: Partial<CulturalPractice>): CulturalPractice {
    return this.repo().create(fields);
  }

  save(practice: CulturalPractice, manager?: EntityManager): Promise<CulturalPractice> {
    return this.repo(manager).save(practice);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
