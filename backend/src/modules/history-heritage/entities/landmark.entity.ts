
import {
  Entity, PrimaryGeneratedColumn, Column, Index,
  ManyToOne, JoinColumn,
} from 'typeorm';
import { Village } from '../../../villages/village.entity';
import { Source } from '../../sources-provenance';

@Entity('landmarks')
@Index('idx_lm_village', ['village_id'])
@Index('fk_lm_source', ['source_id'])
export class Landmark {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'int', unsigned: true })
  village_id: number;

  @Column({ type: 'varchar', length: 255 })
  name_ar: string;

  @Column({ type: 'text', nullable: true })
  name_eng: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  type: string | null;

  @Column({ type: 'text', nullable: true })
  description_ar: string | null;

  @Column({ type: 'text', nullable: true })
  description_eng: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  images: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  source_id: number | null;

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

  @ManyToOne(() => Village, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'village_id' })
  village: Village;

  @ManyToOne(() => Source, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'source_id' })
  source: Source | null;
}
