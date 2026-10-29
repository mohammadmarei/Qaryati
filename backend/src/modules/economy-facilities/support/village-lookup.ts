import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { Village } from '../../../villages/village.entity';

/**
 * Existence check for the village a record belongs to. The village module owns the
 * `village` table; until it exposes an `assertExists` (like `SourcesService`), this single
 * read goes through its entity, the same way the population module does.
 */
@Injectable()
export class VillageLookup {
  constructor(private readonly dataSource: DataSource) {}

  exists(villageId: number, manager?: EntityManager): Promise<boolean> {
    return (manager ?? this.dataSource.manager)
      .getRepository(Village)
      .existsBy({ id: villageId });
  }
}
