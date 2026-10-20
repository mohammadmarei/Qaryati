import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * One change to one record: who made it, what kind of change, and the values
 * before and after. Rows are only ever inserted (ADR-0006).
 *
 * `users_id` keeps the foreign key to `users` in the database (ON DELETE SET
 * NULL), but there is no relation to the User entity here: other modules'
 * entities are not imported (architecture rule 1).
 */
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
  old_value: Record<string, unknown> | null;

  @Column({ type: 'json', nullable: true })
  new_value: Record<string, unknown> | null;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;
}
