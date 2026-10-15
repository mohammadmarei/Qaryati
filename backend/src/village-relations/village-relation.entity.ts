import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import { Village } from '../villages/village.entity';
import { Source } from '../sources/source.entity';

@Entity('village_relations')
@Index('idx_vr_village', ['village_id'])
@Index('idx_vr_related', ['related_village_id'])
@Index('fk_vr_source', ['source_id'])
export class VillageRelation {
  @PrimaryGeneratedColumn({
    type: 'int',
    unsigned: true,
  })
  id: number;

  @Column({
    type: 'int',
    unsigned: true,
  })
  village_id: number;

  @Column({
    type: 'int',
    unsigned: true,
  })
  related_village_id: number;

  @Column({
    type: 'decimal',
    precision: 8,
    scale: 2,
    nullable: true,
  })
  distance_km: string | null;

  @Column({
    type: 'text',
    nullable: true,
  })
  description: string | null;

  @Column({
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  source_id: number | null;

  @ManyToOne(
    () => Village,
    (village) => village.outgoingRelations,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'village_id', referencedColumnName: 'id' })
  village: Village;

  @ManyToOne(
    () => Village,
    (village) => village.incomingRelations,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({
    name: 'related_village_id',
    referencedColumnName: 'id',
  })
  relatedVillage: Village;

  @ManyToOne(
    () => Source,
    (source) => source.villageRelations,
    { nullable: true, onDelete: 'SET NULL' },
  )
  @JoinColumn({ name: 'source_id', referencedColumnName: 'id' })
  source: Source | null;
}