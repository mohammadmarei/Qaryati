import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Village } from '../../../villages/village.entity';
import { Source } from '../../sources-provenance';

@Entity('population_records')
@Index('idx_pop_village', ['village_id'])
@Index('fk_pop_source', ['source_id'])
export class PopulationRecord {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'int', unsigned: true })
  village_id: number;

  @Column({ type: 'smallint' })
  reference_year: number;

  @Column({ type: 'int', unsigned: true })
  population: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  type_of_figure: string | null;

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
