import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { escapeLike } from '../economy-rules';
import { AgriculturalProduct } from '../entities/agricultural-product.entity';
import { VillageAgriculturalProduct } from '../entities/village-agricultural-product.entity';
import type { AgriculturalProductSortField } from './dto/list-agricultural-products-query.dto';

const SORT_COLUMNS: Record<AgriculturalProductSortField, string> = {
  nameAr: 'p.name_ar',
  nameEng: 'p.name_eng',
  id: 'p.id',
};

/**
 * Data access for the crop catalogue (`agricultural_products`). Every write accepts an
 * optional EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class AgriculturalProductsRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(AgriculturalProduct);
  }

  findById(id: number, manager?: EntityManager): Promise<AgriculturalProduct | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findPage(
    q: string | undefined,
    page: PageRequest,
    sort: SortField<AgriculturalProductSortField>[],
  ): Promise<[AgriculturalProduct[], number]> {
    const qb = this.repo().createQueryBuilder('p');
    if (q !== undefined && q.trim() !== '') {
      qb.where('(p.name_ar LIKE :q OR p.name_eng LIKE :q)', {
        q: `%${escapeLike(q.trim())}%`,
      });
    }
    sort.forEach((s, i) =>
      i === 0
        ? qb.orderBy(SORT_COLUMNS[s.field], s.direction)
        : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction),
    );
    qb.addOrderBy('p.id', 'ASC');
    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /** Another product with the same Arabic name (case- and accent-insensitive collation). */
  findByNameAr(
    nameAr: string,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<AgriculturalProduct | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('p')
      .where('p.name_ar = :nameAr', { nameAr });
    if (excludeId !== undefined) qb.andWhere('p.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  /** How many villages are linked to the product. A product that is still linked is not deleted. */
  countVillages(productId: number, manager?: EntityManager): Promise<number> {
    return (manager ?? this.dataSource.manager)
      .getRepository(VillageAgriculturalProduct)
      .countBy({ product_id: productId });
  }

  create(fields: Partial<AgriculturalProduct>): AgriculturalProduct {
    return this.repo().create(fields);
  }

  save(product: AgriculturalProduct, manager?: EntityManager): Promise<AgriculturalProduct> {
    return this.repo(manager).save(product);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
