
import {
  Entity, PrimaryGeneratedColumn, Column, Index,
  ManyToOne, JoinColumn,
} from 'typeorm';
import { Village } from '../villages/village.entity';
import { Source } from '../sources/source.entity';

@Entity('village_name')
@Index('idx_vn_village', ['village_id'])
@Index('fk_vn_source', ['source_id'])
export class VillageName {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'int', unsigned: true })
  village_id: number;

  @Column({ type: 'varchar', length: 255 })
  ar_name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  eng_name: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  name_type: string | null;

  @Column({ type: 'boolean', default: false })
  is_preferred: boolean;

  @Column({ type: 'text', nullable: true })
  meaning: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  source_id: number | null;

  @Column({
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  created_at: Date;

  @ManyToOne(() => Village, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'village_id' })
  village: Village;

  @ManyToOne(() => Source, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'source_id' })
  source: Source | null;
}
