
import {
  Entity, PrimaryGeneratedColumn, Column, Index,
  ManyToOne, JoinColumn,
} from 'typeorm';
import { Village } from '../../../villages/village.entity';
import { Source } from '../../sources-provenance';

@Entity('historical_events')
@Index('idx_he_village', ['village_id'])
@Index('fk_he_source', ['source_id'])
export class HistoricalEvent {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'int', unsigned: true })
  village_id: number;

  @Column({ type: 'varchar', length: 500 })
  title_ar: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  title_eng: string | null;

  @Column({ type: 'text', nullable: true })
  description_ar: string | null;

  @Column({ type: 'text', nullable: true })
  description_eng: string | null;

  @Column({ type: 'date', nullable: true })
  event_date: string | null;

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
