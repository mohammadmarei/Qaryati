import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
} from 'typeorm';
import { OneToMany } from 'typeorm';
import { VillageRelation } from '../village-relations/village-relation.entity';

@Entity('village')
@Index('idx_village_governorate', ['governorate_id'])
export class Village {
  @PrimaryGeneratedColumn({
    type: 'int',
    unsigned: true,
  })
  id: number;

  @Column({ type: 'varchar', length: 255 })
  current_name: string;

  @Column({ type: 'text', nullable: true })
  name_origin_ar: string | null;

  @Column({ type: 'text', nullable: true })
  name_origin_eng: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  english_name: string | null;

  @Column({ type: 'text', nullable: true })
  eng_description: string | null;

  @Column({ type: 'text', nullable: true })
  arabic_description: string | null;

  @Column({ type: 'text', nullable: true })
  historical_overview_ar: string | null;

  @Column({ type: 'text', nullable: true })
  historical_overview_eng: string | null;

  @Column({
    type: 'decimal',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  latitude: string | null;

  @Column({
    type: 'decimal',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  longitude: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  governorate_id: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  administrative_area: string | null;

  @Column({
    type: 'decimal',
    precision: 8,
    scale: 2,
    nullable: true,
  })
  elevation_meters: string | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 3,
    nullable: true,
  })
  land_area_dunums: string | null;

  @Column({
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  created_at: Date;

  @Column({
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
    onUpdate: 'CURRENT_TIMESTAMP',
  })
  updated_at: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  record_status: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  image: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  alt_image: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  light: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  feature_to_homepage: string | null;

  /** Normalised names behind the FULLTEXT search index; filled by VillageSearchIndex, never returned by the API. */
  @Column({ type: 'text', nullable: true, select: false })
  search_text: string | null;
  
  @OneToMany(
    () => VillageRelation,
    (relation) => relation.village,
    )
    outgoingRelations: VillageRelation[];

    @OneToMany(
    () => VillageRelation,
    (relation) => relation.relatedVillage,
    )
    incomingRelations: VillageRelation[];
}