
import {
  Entity, PrimaryGeneratedColumn, Column, Index,
  ManyToOne, JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('verification')
@Index('idx_ver_entity', ['entity_type', 'entity_id'])
@Index('fk_ver_user', ['verified_by'])
export class Verification {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'varchar', length: 100 })
  entity_type: string;

  @Column({ type: 'int', unsigned: true })
  entity_id: number;

  @Column({ type: 'varchar', length: 50, default: 'pending' })
  status: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  verified_by: number | null;

  @Column({ type: 'datetime', nullable: true })
  verified_at: Date | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'verified_by' })
  verifier: User | null;
}
