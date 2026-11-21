import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Village } from '../../../villages/village.entity';
import { Source } from '../../sources-provenance';

/** A cultural characteristic of a village: a craft, a food, an agricultural practice, a custom… (migration CreateCulturalPractices). */
@Entity('cultural_practices')
@Index('idx_cp_village', ['village_id'])
@Index('fk_cp_source', ['source_id'])
export class CulturalPractice {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'int', unsigned: true })
  village_id: number;

  @Column({ type: 'varchar', length: 40 })
  category: string;

  @Column({ type: 'varchar', length: 255 })
  name_ar: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name_eng: string | null;

  @Column({ type: 'text', nullable: true })
  description_ar: string | null;

  @Column({ type: 'text', nullable: true })
  description_eng: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  source_id: number | null;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToOne(() => Village, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'village_id' })
  village: Village;

  @ManyToOne(() => Source, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'source_id' })
  source: Source | null;
}
