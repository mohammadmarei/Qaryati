import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
} from 'typeorm';

import { VillageRelation } from '../../../village-relations/village-relation.entity';

@Entity('sources')
export class Source {
  @PrimaryGeneratedColumn({
    type: 'int',
    unsigned: true,
  })
  id: number;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  author: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  organization: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  url: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_type: string | null;

  @Column({ type: 'date', nullable: true })
  publication_date: string | null;

  @Column({ type: 'datetime', nullable: true })
  accessed_at: Date | null;

  @Column({ type: 'text', nullable: true })
  notes_ar: string | null;

  @Column({ type: 'text', nullable: true })
  notes_eng: string | null;

  @Column({
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  created_at: Date;

  @Column({ type: 'text', nullable: true })
  related_villages: string | null;

  @Column({ type: 'text', nullable: true })
  reference: string | null;

  @OneToMany(
    () => VillageRelation,
    (relation) => relation.source,
  )
  villageRelations: VillageRelation[];
}
