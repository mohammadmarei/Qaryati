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

@Entity('facilities')
@Index('idx_fa_village', ['village_id'])
@Index('fk_fa_source', ['source_id'])
export class Facility {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'int', unsigned: true })
  village_id: number;

  @Column({ type: 'varchar', length: 255 })
  name_ar: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name_eng: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  type: string | null;

  /** Stored as text by the base schema; the API reads and writes it as a whole number. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  count: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  source_id: number | null;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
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
