import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { escapeLike } from '../economy-rules';
import { VillageAgriculturalProduct } from '../entities/village-agricultural-product.entity';
import type { AgriculturalProductSortField } from './dto/list-agricultural-products-query.dto';

const SORT_COLUMNS: Record<AgriculturalProductSortField, string> = {
  nameAr: 'p.name_ar',
  nameEng: 'p.name_eng',
  id: 'p.id',
};

/**
 * Data access for `village_agricultural_products`: which village grows which catalogue product.
 * The table has a composite key (village, product) and no id of its own.
 */
@Injectable()
export class VillageProductsRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(VillageAgriculturalProduct);
  }

  /** The link with its catalogue entry loaded. */
  findLink(
    villageId: number,
    productId: number,
    manager?: EntityManager,
  ): Promise<VillageAgriculturalProduct | null> {
    return this.repo(manager).findOne({
      where: { village_id: villageId, product_id: productId },
      relations: { product: true },
    });
  }

  findPage(
    villageId: number,
    q: string | undefined,
    page: PageRequest,
    sort: SortField<AgriculturalProductSortField>[],
  ): Promise<[VillageAgriculturalProduct[], number]> {
    const qb = this.repo()
      .createQueryBuilder('vap')
      .innerJoinAndSelect('vap.product', 'p')
      .where('vap.village_id = :villageId', { villageId });
    if (q !== undefined && q.trim() !== '') {
      qb.andWhere('(p.name_ar LIKE :q OR p.name_eng LIKE :q)', {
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

  create(fields: Partial<VillageAgriculturalProduct>): VillageAgriculturalProduct {
    return this.repo().create(fields);
  }

  save(
    link: VillageAgriculturalProduct,
    manager?: EntityManager,
  ): Promise<VillageAgriculturalProduct> {
    return this.repo(manager).save(link);
  }

  async delete(villageId: number, productId: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ village_id: villageId, product_id: productId });
  }
}
