import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { VillageName } from '../../../village-names/village-name.entity';

/** Data access for `village_name`. Every write accepts an EntityManager so it can join a transaction. */
@Injectable()
export class VillageNamesRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(VillageName);
  }

  findById(id: number, manager?: EntityManager): Promise<VillageName | null> {
    return this.repo(manager).findOneBy({ id });
  }

  /** The same Arabic name of the same type for the village (case- and accent-insensitive column collation). */
  findDuplicate(
    fields: Pick<VillageName, 'village_id' | 'ar_name' | 'name_type'>,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<VillageName | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('vn')
      .where('vn.village_id = :villageId', { villageId: fields.village_id })
      .andWhere('vn.ar_name = :arName', { arName: fields.ar_name })
      .andWhere('vn.name_type <=> :nameType', { nameType: fields.name_type });
    if (excludeId !== undefined) qb.andWhere('vn.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  /** Ids of the village's preferred names other than `exceptId` (at most one, by the unique index). */
  async preferredIds(villageId: number, exceptId: number | undefined, manager: EntityManager): Promise<number[]> {
    const rows = await this.repo(manager).find({ where: { village_id: villageId, is_preferred: true }, select: { id: true } });
    return rows.map((r) => r.id).filter((id) => id !== exceptId);
  }

  async setPreferred(id: number, preferred: boolean, manager: EntityManager): Promise<void> {
    await this.repo(manager).update({ id }, { is_preferred: preferred });
  }

  create(fields: Partial<VillageName>): VillageName {
    return this.repo().create(fields);
  }

  save(name: VillageName, manager?: EntityManager): Promise<VillageName> {
    return this.repo(manager).save(name);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
