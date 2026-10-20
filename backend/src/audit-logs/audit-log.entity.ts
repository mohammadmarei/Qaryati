
import {
  Entity, PrimaryGeneratedColumn, Column, Index,
  ManyToOne, JoinColumn,
} from 'typeorm';
import { User } from '../modules/users/entities/user.entity';

@Entity('audit_logs')
@Index('idx_audit_entity', ['entity_type', 'entity_id'])
@Index('fk_audit_user', ['users_id'])
export class AuditLog {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'int', unsigned: true, nullable: true })
  users_id: number | null;

  @Column({ type: 'varchar', length: 100 })
  entity_type: string;

  @Column({ type: 'int', unsigned: true })
  entity_id: number;

  @Column({ type: 'varchar', length: 50 })
  action: string;

  @Column({ type: 'json', nullable: true })
  old_value: unknown | null;

  @Column({ type: 'json', nullable: true })
  new_value: unknown | null;

  @Column({
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  created_at: Date;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'users_id' })
  user: User | null;
}
